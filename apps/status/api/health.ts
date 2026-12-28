import { healthHandler } from "../server/health";

export default { fetch: (req: Request) => healthHandler(req, process.env) };
