# 05: Say how to write a safe delete

**Type:** implementation

**What to build:** The Agent shells section of the development docs says to delete by a literal path, or with `"${VAR:?}"` in Bash, so that an empty variable stops the command. Claude Code's safety check refuses a delete whose target could expand to a root folder, such as `rm $M/$p`, together with everything else in that command. It did so three times in epics 29 and 30. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] [Agent shells](../../../development.md#agent-shells) states the rule and the reason.
