import { Card, Display, Kicker, buttonClass } from '@/components/ui';

type Props = {
  /** Current plan title, when one exists. */
  planTitle?: string | null;
  /** Short meta line shown under the plan title. */
  planMetaShort?: string | null;
};

const CLAUDE_CODE_URL = 'https://claude.ai/code';

/** Points the athlete to Claude, where Workout Plans are now created, reviewed, and published. */
export function CoachInClaudeCard({ planTitle, planMetaShort }: Props) {
  return (
    <Card className="flex flex-col gap-2 p-4">
      <Kicker>Coach</Kicker>
      <Display as="h2" className="text-[18px]">
        {planTitle ?? 'No plan yet'}
      </Display>
      {planMetaShort ? <div className="text-[12.5px] font-semibold text-mut">{planMetaShort}</div> : null}
      <p className="m-0 text-[13px] leading-relaxed text-mut">
        Plans are built with Claude. Open a coaching session on the personal-trainer repo and ask for a new plan, a
        check-in, a tweak, or a progress review. Arnold and Dr Mike challenge every plan before it lands here.
      </p>
      <a
        href={CLAUDE_CODE_URL}
        target="_blank"
        rel="noreferrer"
        className={buttonClass('soft', 'h-10 w-full px-[18px] font-display text-[14px]')}
      >
        Open Claude →
      </a>
    </Card>
  );
}
