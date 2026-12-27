---
name: cleanup
description: Remove what landed epics leave behind (worktrees, branches, builds, scratch and temp files), after the retro.
argument-hint: '[dry run]'
disable-model-invocation: true
---

Sorts every leftover into one of three groups. Running this skill approves
deleting the first group only.

- **Spent**: its work is on `main`, or a command makes it again. Delete it.
- **Unsure**: it holds something that exists nowhere else, or you cannot tell.
  Show it and ask.
- **In use**: a running process or a `claimed` epic needs it. Leave it.

Run everything from the main folder. With `dry run`, stop after step 2.

## Steps

1. **Survey.** Run these together in one call; they change nothing:

    ```sh
    git worktree list; ls .claude/worktrees
    git branch -vv --no-merged main; git branch -vv --merged main
    git branch -r; git stash list; git status --short
    npm run --silent status -- --list claimed
    ls -A . .scratch .builds .next
    cat .scratch/demo.json
    node --input-type=module -e "
      import { listProcesses } from './scripts/processes.mjs';
      for (const p of listProcesses().filter((p) => !p.commandLine?.includes('--lsp')))
        if (/discfolio|demo-mode|run-server|next|check\.mjs|run-tests/i.test((p.commandLine ?? '') + (p.cwd ?? '')))
          console.log(p.pid, p.commandLine?.slice(0, 200));"
    ```

    Done when every worktree, local and remote branch, stash, build folder and
    entry of `.scratch/` is in a group by the table below.

2. **Show** the three groups, with the reason for each unsure item.
3. **Delete** the spent group. Look inside anything the table does not name
   before deleting it. When a command refuses, move the item to unsure with
   the reason it gave; `--discard`, `git branch -D` and `--force` are for items
   the user has approved by name.
4. **Verify** with the survey's Git and `ls` commands. Done when nothing spent
   is left, `git status --short` prints what it did in step 1, and every unsure
   and in-use item is still there.
5. **Report** what was deleted, what was left because it is in use, and the
   unsure items, each as a question. Delete those the user approves.

## What goes where

| Leftover                                                      | Spent when                                                                                           | How to delete                                           | Otherwise |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | --------- |
| Worktree                                                      | its branch has commits of its own, is merged into `main`, and no process but its own demo runs in it | `npm run worktree:clean -- <name>`, one at a time       | unsure    |
| Local branch                                                  | the same, and no worktree has it checked out                                                         | `git branch -d <name>`                                  | unsure    |
| Remote branch                                                 | never: deleting it changes GitHub                                                                    | after approval, `git push origin --delete <name>`       | unsure    |
| Stash                                                         | never                                                                                                | after approval, `git stash drop`                        | unsure    |
| `.builds/<name>`                                              | no demo, test or check runs from the main folder                                                     | delete the folder                                       | in use    |
| `.next`                                                       | no `npm run dev`, `npm run build` or `npm start` runs from the main folder                           | delete the folder; the next `npm run dev` starts slower | in use    |
| `.scratch/`: screenshots, logs, test databases, empty folders | nothing running uses them                                                                            | delete each by its literal path                         | in use    |
| `.scratch/`: patches, notes, scripts, anything else           | never                                                                                                | after approval, by its literal path                     | unsure    |
| `discfolio-*` in the system's temp folder                     | see [Temp folders](#temp-folders)                                                                    | see there                                               | in use    |

- **A branch without commits of its own looks merged**, though another session
  may have just created it. `worktree:clean` refuses its worktree; do not
  `--discard` it without approval. For a branch without a worktree, check with
  `git reflog show <branch>`: when no entry made a commit, only
  `branch: Created from` or a fast-forward, reset or rebase, the branch is
  unsure.
- **A `claimed` epic** keeps its `integration/NN-*` and `ticket/NN-*` branches
  and their worktrees in use, merged or not.
- **For an unmerged branch**, give the user its last commit date and the
  number of commits `git cherry main <branch>` marks with `+`. A branch from
  before a history rewrite shows as unmerged although `main` has its changes.
- **Always keep** `.data/` (the user's collection and its backups), `.env*`,
  `node_modules/`, `.scratch/.gitkeep`, `.scratch/check-logs/`,
  `.scratch/demo-artwork/` (downloaded covers) and the `.scratch/demo.json` of
  a running demo. Leave the user's dev server and demo running.

## Temp folders

Demos and tests that were killed leave folders in the system's temp folder,
often hundreds. This removes the demo folders older than an hour whose demo is
no longer running:

```sh
node --input-type=module -e "
  import { removeOldDemoFolders } from './scripts/demo-cleanup.mjs';
  console.log(removeOldDemoFolders({ maxAgeMs: 60 * 60 * 1000 }).length, 'removed');"
```

The other `discfolio-*` folders there come from tests and scripts. Those older
than a day are spent when they hold only test files, such as `config`, `app`,
`discfolio.sqlite` and `font-mock.cjs`; list their contents first. Count
folders rather than measuring them, since `du` over them is slow.
