// ─── ClaimPilot Backend Configuration ───

export const config = {
  port: parseInt(process.env.PORT ?? "3001", 10),
  wsPort: parseInt(process.env.WS_PORT ?? "3002", 10),
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? "",
  supabaseUrl: process.env.SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY ?? "",
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? "http://localhost:3000",
} as const;

export function validateConfig(): void {
  if (!config.anthropicApiKey) {
    console.warn("[config] ANTHROPIC_API_KEY is not set — Claude calls will fail");
  }
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    console.warn("[config] Supabase credentials not set — persistence disabled");
  }
}
