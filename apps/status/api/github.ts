// Vercel Function wrapper; the logic is in server/ and runs on any host with Request/Response.
import { proxyGithub } from "../server/github";

export default { fetch: (req: Request) => proxyGithub(req, process.env) };
