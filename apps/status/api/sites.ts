import { sitesHandler } from "../server/sites";

export default { fetch: (req: Request) => sitesHandler(req, process.env) };
