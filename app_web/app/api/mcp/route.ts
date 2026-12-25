import { createTrainerMcpHandler } from '@/lib/server/mcp/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Generating an exercise image can take over a minute.
export const maxDuration = 120;

const handler = createTrainerMcpHandler();

export { handler as DELETE, handler as GET, handler as POST };
