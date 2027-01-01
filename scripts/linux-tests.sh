#!/bin/bash
# The part of `npm run test:linux` that runs in WSL; linux-tests.mjs starts it in
# the worktree. Arguments: the length in bytes of the list of files to copy, that
# of the list of executable ones, `browser` or `no-browser`, and the command.
# The input holds both lists, and then stays open for as long as the run is wanted.
#
# It writes only to its cache folder in the home folder, which it keeps, and to new
# folders in /tmp and /dev/shm, which it removes, like those that a killed run left.
# It installs nothing for the whole system.
set -euo pipefail

cache="${XDG_CACHE_HOME:-$HOME/.cache}/discfolio-linux-tests"
worktree="$PWD"
exec 3<&0 </dev/null

fail() {
    echo "test:linux: $*" >&2
    exit 1
}

# The Debian and Ubuntu packages of the programs that are missing.
check_programs() {
    local entry missing=()
    for entry in git:git curl:curl tar:tar gzip:gzip ps:procps \
        make:make g++:g++ python3:python3; do
        command -v "${entry%%:*}" >/dev/null || missing+=("${entry#*:}")
    done
    [[ ${#missing[@]} -eq 0 ]] ||
        fail "Missing system packages in WSL: ${missing[*]}. Install them there, for example with: sudo apt-get install ${missing[*]}"
}

# Git reads the listed files from the worktree into a new repository and checks
# them out there, so they get the line endings and modes of a checkout on Linux.
copy_worktree() {
    local repo="$run/repo"
    git init --quiet --initial-branch=main "$repo"
    local from_worktree=(git "--git-dir=$repo/.git" "--work-tree=$worktree"
        -c core.autocrlf=input -c core.safecrlf=false -c core.fileMode=false
        --literal-pathspecs)
    head -c "$1" <&3 | "${from_worktree[@]}" add --force \
        --pathspec-from-file=- --pathspec-file-nul
    head -c "$2" <&3 | "${from_worktree[@]}" update-index --chmod=+x -z --stdin
    git -C "$repo" -c user.name=test -c user.email=test@example.com \
        commit --quiet --message='Copy of the worktree'
    git -C "$repo" reset --quiet --hard
    echo "Copied $(git -C "$repo" ls-files | wc -l) files to $repo."
}

# Puts the Node.js version of .nvmrc first in PATH: the newest one in the cache
# that fits, or else a download from nodejs.org.
use_node() {
    local version arch folder release line archive
    version=$(tr -d 'v[:space:]' <.nvmrc)
    [[ $version =~ ^[0-9]+(\.[0-9]+\.[0-9]+)?$ ]] ||
        fail "Cannot read the version in .nvmrc: $version"
    case $(uname -m) in
        x86_64) arch=x64 ;;
        aarch64) arch=arm64 ;;
        *) fail "No Node.js download is known for $(uname -m)." ;;
    esac
    mkdir -p "$cache/node"
    folder=$(find "$cache/node" -mindepth 1 -maxdepth 1 \
        \( -name "v$version" -o -name "v$version.*" \) | sort -V | tail -n 1)
    if [[ -z $folder ]]; then
        release="latest-v$version.x"
        [[ $version != *.* ]] || release="v$version"
        release="https://nodejs.org/dist/$release"
        curl -fsS --retry 3 -o "$run/node-sums" "$release/SHASUMS256.txt"
        line=$(grep -E " node-v[0-9.]+-linux-$arch\.tar\.gz$" "$run/node-sums")
        archive=${line##* }
        curl -fsS --retry 3 -o "$run/$archive" "$release/$archive"
        (cd "$run" && sha256sum --check --quiet <<<"$line")
        folder=${archive#node-}
        folder="$cache/node/${folder%%-*}"
        # Renamed when it is complete, so a run that is stopped leaves no half.
        rm -rf "${cache:?}/node/partial"
        mkdir "$cache/node/partial"
        tar -xzf "$run/$archive" --strip-components=1 -C "$cache/node/partial"
        mv -T "$cache/node/partial" "$folder"
    fi
    export PATH="$folder/bin:$PATH"
    echo "Node.js $(node --version) from $folder."
}

# Starts Chromium once, before the test build, and names the system packages that
# are missing when it does not start. The dry run only asks apt-get.
check_browser() {
    npx playwright install chromium
    if ! node --input-type=module --eval "
        import { chromium } from 'playwright';
        try {
            await (await chromium.launch()).close();
        } catch (error) {
            console.error(error.message);
            process.exit(1);
        }"; then
        npx playwright install-deps --dry-run chromium || true
        fail 'Chromium does not start in WSL, so no test was run. Install the missing system packages named above there.'
    fi
}

run_tests() {
    local browser=$1
    shift
    cd "$run/repo"
    use_node
    export npm_config_cache="$cache/npm"
    export npm_config_update_notifier=false
    export PLAYWRIGHT_BROWSERS_PATH="$cache/ms-playwright"
    npm ci --no-audit --no-fund --loglevel=error
    [[ $browser == no-browser ]] || check_browser
    "$@"
}

# Removes the given folders, after stopping every process that works in one of them,
# detached ones included.
remove_folders() {
    local _ process cwd folder found
    for _ in 1 2 3 4 5; do
        found=
        for process in /proc/[0-9]*; do
            cwd=$(readlink "$process/cwd") || continue
            for folder in "$@"; do
                [[ $cwd/ == "$folder"/* && ${process#/proc/} != "$$" ]] || continue
                kill -KILL "${process#/proc/}"
                found=1
            done
        done
        [[ -n $found ]] || break
        sleep 0.2
    done
    rm -rf "$@"
} 2>/dev/null

# Whether this script runs for another run too, from any worktree. What a killed one
# started has the same command line, but works in the run's folder.
another_run_goes() {
    local process words
    for process in /proc/[0-9]*; do
        [[ ${process#/proc/} != "$$" ]] || continue
        words=()
        mapfile -d '' -t words <"$process/cmdline" || continue
        [[ ${words[1]:-} == *linux-tests.sh ]] || continue
        [[ $(readlink "$process/cwd") == /tmp/discfolio-linux-* ]] || return 0
    done
    return 1
} 2>/dev/null

# Removes what earlier runs left because they were killed. The folders are listed
# before the look for other runs, so one of a run that starts meanwhile is not among
# them. A run that was just stopped gets some time to remove its own.
remove_leftovers() {
    local _ folders
    for _ in {1..20}; do
        mapfile -d '' -t folders < <(find /tmp /dev/shm -mindepth 1 -maxdepth 1 \
            -type d -user "$UID" -name 'discfolio-linux-??????' -print0)
        [[ ${#folders[@]} -gt 0 ]] || return 0
        if ! another_run_goes; then
            if remove_folders "${folders[@]}"; then
                echo "Removed what a stopped run left: ${folders[*]}."
            else
                echo "Could not remove all that a stopped run left: ${folders[*]}."
            fi
            return 0
        fi
        sleep 0.5
    done
    echo "Kept ${folders[*]}, because another run is going."
}

# Ends the script once. A forced stop on Windows sends HUP, and the watcher TERM at
# the same moment; a second `exit` would skip the clean-up.
stop() {
    [[ -z ${stopping:-} ]] || return 0
    stopping=1
    exit 143
}

clean_up() {
    set +e
    trap '' HUP INT TERM
    [[ -z ${watcher:-} ]] || kill "$watcher"
    remove_folders "$run" ${memory:+"$memory"}
} 2>/dev/null

# Windows folders in PATH would offer programs that a Linux system does not have.
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
# The settings of this account, such as signing or hooks, are not the tests'.
export GIT_CONFIG_GLOBAL=/dev/null
export LANG=C.UTF-8

check_programs
remove_leftovers
run=$(mktemp -d /tmp/discfolio-linux-XXXXXX)
trap clean_up EXIT
trap stop HUP INT TERM
# The tests' temporary files, such as databases and browser profiles, are kept in
# memory. The install and the build leave a lot to write to the disk, and SQLite
# would wait for it on every commit, for seconds, while the server answers nothing.
memory=$(mktemp -d /dev/shm/discfolio-linux-XXXXXX)
export TMPDIR="$memory"

copy_worktree "$1" "$2"
shift 2
run_tests "$@" 3<&- &
tests=$!
# Nothing more is written, so the read ends when the Windows side is gone.
(
    read -r <&3 || true
    kill -TERM "$$"
) &
watcher=$!
code=0
wait "$tests" || code=$?
stopping=1
exit "$code"
