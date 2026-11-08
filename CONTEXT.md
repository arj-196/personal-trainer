# Personal Trainer

Personal Trainer stores an athlete's training data and runs workouts in the web app. Claude coaching sessions create, review, and publish Workout Plans through the Trainer MCP.

## Language

**Workspace**:
A named personal data folder containing one athlete profile, Workout Plan versions, and check-ins.
_Avoid_: Account, tenant, project

**Athlete Profile**:
The structured description of the person the trainer is programming for.
_Avoid_: User profile, customer profile

**Workout Plan**:
A multi-day training prescription, stored as numbered versions; exactly one version is current and shown in the app.
_Avoid_: Program, routine

**Plan Draft**:
A Workout Plan still being shaped in a Coaching Session; it becomes a new Workout Plan version only when published.
_Avoid_: Proposal, candidate

**Workout Day**:
One scheduled training day inside a **Workout Plan**.
_Avoid_: Session, workout

**Workout Session**:
The act of executing one **Workout Day** with timer guidance and completion tracking.
_Avoid_: Plan, workout day

**Workout Block**:
An executable unit inside a **Workout Session**, such as warm-up, exercise, finisher, or recovery.
_Avoid_: Card, item

**Check-in**:
A dated athlete update used by the trainer workflow when generating a future **Workout Plan**.
_Avoid_: Survey, report

**Coaching Session**:
A Claude conversation, on the web or phone, that runs a coaching workflow (new plan, check-in, adjust plan, progress review, workout Q&A) against the Trainer MCP.
_Avoid_: Chat, generation job

**Athlete Remarks**:
What the athlete says they want changed or kept for the coming week, gathered before drafting and after presenting; they bind the Plan Draft and both reviewers.
_Avoid_: Feedback, comments

**Review Loop**:
Arnold (growth and progression) and Dr Mike (safety and recovery) challenge a Plan Draft in rounds until both approve or the round limit is reached.
_Avoid_: Approval flow, critique

**Trainer MCP**:
The MCP endpoint on the web app (`/api/mcp`) that gives Claude read and write access to Workspaces, Check-ins, and Workout Plans.
_Avoid_: Trainer API, backend

**Active Workspace**:
The **Workspace** the web app currently treats as "mine" for navigation — the last workspace opened in this browser, persisted client-side. Powers the Workout tab and the Home "Today" card.
_Avoid_: Default workspace, current account, selected workspace

**Recipe Workspace**:
The draft state used to collect ingredients, constraints, and mode before recipe recommendations are generated.
_Avoid_: Recipe editor, pantry

**Saved Recipe Snapshot**:
An immutable saved recipe recommendation together with the recipe state that produced it.
_Avoid_: Recipe, favorite

## Relationships

- A **Workspace** has exactly one current **Athlete Profile** and may have many **Check-ins**.
- A **Workspace** may contain many **Workout Plan** versions, at most one of them current.
- A **Plan Draft** becomes a **Workout Plan** version only when the athlete approves it in a **Coaching Session**.
- A **Workout Plan** contains one or more **Workout Days**.
- A **Workout Session** executes exactly one **Workout Day**.
- A **Workout Day** produces one or more **Workout Blocks** for session execution.
- A **Recipe Workspace** may produce many **Saved Recipe Snapshots** over time.
- A browser has at most one **Active Workspace**; it is a client-side navigation concept (localStorage), never stored in the database. Fallback when unset: first workspace alphabetically; with zero workspaces, workspace-scoped tabs show a setup empty state.

## Example dialogue

> **Dev:** "Should mobile edit the **Workout Plan** when a block is marked done?"
> **Domain expert:** "No. Completion belongs to the **Workout Session** on that device; the **Workout Plan** remains the published prescription. To change it, start a **Coaching Session**."

## Flagged ambiguities

- "web UI" previously referred to all user-facing app code. Resolved: use **web app** for `app_web/` and **shared package** for TypeScript domain logic used by the web app.
- "all my workouts" / "the workout overview screen" have been used informally to mean the **Workspace** page (athlete profile, the coach card, and **Check-ins**). Resolved: this is the **Workspace**, not the **Workout Plan** view (which shows the current plan's **Workout Days**). **Check-ins** live on the **Workspace** page; the **Workout Plan** view links up to its parent **Workspace** so a check-in is reachable from where the plan is read.
