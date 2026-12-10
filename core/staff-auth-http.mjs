const sessionCookie = "__Host-goldland-session";
const cookieAttributes = "Path=/; Secure; HttpOnly; SameSite=Strict";
const maxLoginBytes = 4096;
const maxAttempts = 12;
const attemptWindowMs = 60_000;
const methods = new Map([
  ["/api/staff/session", "GET"],
  ["/api/staff/sign-in", "POST"],
  ["/api/staff/sign-out", "POST"]
]);

export function reply(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

export function readToken(req) {
  const cookies = (req.headers.cookie ?? "").split(";").map((cookie) => cookie.trim());
  const matches = cookies.filter((cookie) => cookie.startsWith(`${sessionCookie}=`));
  return matches.length === 1 ? matches[0].slice(sessionCookie.length + 1) : undefined;
}

export function createStaffAuthRoutes(auth, origin) {
  const attempts = [];

  return async function handleStaffAuth(req, res, pathname) {
    const method = methods.get(pathname);
    if (!method) return false;
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== method) {
      res.setHeader("Allow", method);
      reply(res, 405, { error: "Method not allowed." });
    } else if (method === "POST" && req.headers.origin !== origin) {
      reply(res, 403, { error: "Request origin is invalid." });
    } else if (pathname === "/api/staff/session") {
      const staff = auth.getStaff(readToken(req));
      if (staff) reply(res, 200, { staff });
      else reply(res, 401, { error: "Sign in to continue." });
    } else if (pathname === "/api/staff/sign-out") {
      auth.signOut(readToken(req));
      res.setHeader("Set-Cookie", `${sessionCookie}=; Max-Age=0; ${cookieAttributes}`);
      res.writeHead(204);
      res.end();
    } else {
      const length = Number(req.headers["content-length"]);
      const type = req.headers["content-type"]?.split(";")[0].trim().toLowerCase();
      if (type !== "application/json") {
        reply(res, 415, { error: "Send JSON credentials." });
        return true;
      }
      if (!Number.isInteger(length) || length < 1 || length > maxLoginBytes) {
        reply(res, 400, { error: "Invalid sign-in request size." });
        return true;
      }
      const now = Date.now();
      while (attempts.length && attempts[0] <= now - attemptWindowMs) attempts.shift();
      if (attempts.length >= maxAttempts) {
        res.setHeader("Retry-After", Math.max(1, Math.ceil((attempts[0] + attemptWindowMs - now) / 1000)));
        reply(res, 429, { error: "Too many sign-in attempts. Try again shortly." });
        return true;
      }
      attempts.push(now);
      let credentials;
      try {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        credentials = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        reply(res, 400, { error: "Invalid sign-in request." });
        return true;
      }
      const token = await auth.signIn({ username: credentials?.username, password: credentials?.password });
      if (token) {
        auth.signOut(readToken(req));
        res.setHeader("Set-Cookie", `${sessionCookie}=${token}; ${cookieAttributes}`);
        res.writeHead(204);
        res.end();
      } else {
        reply(res, 401, { error: "Username or password is incorrect." });
      }
    }
    return true;
  };
}
