// Stand-in for Cloudflare's built-in module, so the Worker loads in Node tests.
export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }
