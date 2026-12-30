import assert from "node:assert/strict";
import { mayDispatch, pageWorkActive, routeIdentity } from "../src/play-consent.ts";
const route = routeIdentity("anthropic", ["anthropic", "gemini"]);
assert(!mayDispatch(true, undefined, route), "new or restored file cannot dispatch");
assert(mayDispatch(true, route, route), "explicit consent allows same route");
assert(!mayDispatch(true, route, routeIdentity("gemini", ["anthropic","gemini"])), "provider switch needs confirmation");
assert(!mayDispatch(true, route, routeIdentity("anthropic", ["anthropic","gemini","groq"])), "new fallback needs confirmation");
assert(mayDispatch(false, undefined, route), "sideload stays unchanged");
console.log("Play consent synthetic regression passed");

const switched = routeIdentity("gemini", ["anthropic", "gemini"]);
assert(!pageWorkActive("queued", true, route, switched), "stale queued page cannot keep service alive");
assert(pageWorkActive("building", true, route, switched), "in-flight request can finish");
assert(pageWorkActive("queued", false, undefined, switched), "sideload pages remain eligible");
