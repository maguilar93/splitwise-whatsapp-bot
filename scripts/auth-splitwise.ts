import "dotenv/config";
import http from "node:http";
import { URL } from "node:url";
import { saveOAuthToken } from "../src/splitwise/client.js";

const consumerKey = process.env.SPLITWISE_CONSUMER_KEY;
const consumerSecret = process.env.SPLITWISE_CONSUMER_SECRET;
const redirectUri =
  process.env.SPLITWISE_REDIRECT_URI ?? "http://localhost:3000/callback";

if (!consumerKey || !consumerSecret) {
  console.error(
    "Set SPLITWISE_CONSUMER_KEY and SPLITWISE_CONSUMER_SECRET in .env first.",
  );
  process.exit(1);
}

const state = Math.random().toString(36).slice(2);
const authorizeUrl = new URL("https://secure.splitwise.com/oauth/authorize");
authorizeUrl.searchParams.set("client_id", consumerKey);
authorizeUrl.searchParams.set("redirect_uri", redirectUri);
authorizeUrl.searchParams.set("response_type", "code");
authorizeUrl.searchParams.set("state", state);

const server = http.createServer(async (req, res) => {
  if (!req.url?.startsWith("/callback")) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const url = new URL(req.url, redirectUri);
  const code = url.searchParams.get("code");
  const returnedState = url.searchParams.get("state");

  if (!code || returnedState !== state) {
    res.writeHead(400);
    res.end("Invalid OAuth callback");
    return;
  }

  try {
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: consumerKey,
      client_secret: consumerSecret,
      redirect_uri: redirectUri,
      code,
    });

    const tokenResponse = await fetch("https://secure.splitwise.com/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });

    const tokenData = (await tokenResponse.json()) as {
      access_token?: string;
      error?: string;
    };

    if (!tokenResponse.ok || !tokenData.access_token) {
      throw new Error(tokenData.error ?? tokenResponse.statusText);
    }

    await saveOAuthToken(tokenData.access_token);

    res.writeHead(200, { "Content-Type": "text/html" });
    res.end("<h1>Splitwise connected</h1><p>You can close this tab and start the bot.</p>");
    console.log("Splitwise OAuth complete. Token saved to data/splitwise-token.json");
    server.close();
    process.exit(0);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.writeHead(500);
    res.end(`OAuth failed: ${message}`);
    console.error(message);
    server.close();
    process.exit(1);
  }
});

const port = Number(new URL(redirectUri).port || 3000);
server.listen(port, () => {
  console.log("Open this URL in your browser to authorize Splitwise:\n");
  console.log(authorizeUrl.toString());
  console.log(`\nWaiting for callback on ${redirectUri} ...`);
});
