# Arnold + Dr Mike review loop

Two reviewer subagents challenge a validated plan draft until both approve or the round limit is reached. Arnold (`arnold`) judges growth and progression; Dr Mike (`dr-mike`) judges safety and recovery.

## Each round

1. **Dispatch both reviewers in parallel** — one message, two Agent calls. Give each the same brief:
   - Athlete Profile JSON;
   - the recent check-ins (dates, ratings, wins, struggles, notes);
   - the athlete remarks, verbatim;
   - the plan draft JSON exactly as `validate_plan` returned it;
   - the round number and the blocking issues still open from earlier rounds.
2. **Read both verdicts.** Both `APPROVED` ends the loop.
3. **Revise.** Fix every blocking issue from both reviewers. Take a suggestion when it serves the athlete remarks and fits the session length. When reviewers conflict, decide in this order: athlete remarks, then Dr Mike on pain, injury, and recovery, then Arnold on everything else. Run `validate_plan` again.
4. **Log the round**: each reviewer's verdict, their blocking issues, and the change you made for each (or why you declined it).

## Ending

- Both approved: the plan is ready to present.
- Round limit reached: present the latest draft with the blocking issues each reviewer still holds, so the athlete decides.

The round log is what you show the athlete as the debate.
