import { createTrainerMcpHandler } from '@/lib/server/mcp/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const handler = createTrainerMcpHandler();

export { handler as DELETE, handler as GET, handler as POST };
