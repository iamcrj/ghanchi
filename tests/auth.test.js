import {Buffer} from "node:buffer";
import {test} from "node:test";
import assert from "node:assert/strict";
import {authenticate, authEndpoint, browserSignIn} from "../src/auth.js";

const url = "https://auth.example.com/login";
test("rejects blank input and missing or insecure endpoints before sending credentials", async () => {
  const unexpected = () => assert.fail("request should not be sent");
  assert.equal(await authenticate(url, "  \t ", unexpected), false);
  for (const endpoint of [undefined,"","/login","http://example.org","https://user:password@example.org"]) {
    assert.equal(await authenticate(endpoint,"sample",unexpected),false);
  }
  assert.ok(authEndpoint("http://localhost:4000/auth"));
});

test("sends just the UTF-8 Base64 passphrase in a plain POST and requires HTTP 200", async () => {
  const passphrase = "  café ₹ 🔐  ";
  for (const status of [200,201,204,302,400,401,403,500]) {
    const success = await authenticate(url,passphrase,async (endpoint,options)=>{
      assert.equal(endpoint,url);
      assert.equal(options.method,"POST");
      assert.equal(options.body,Buffer.from(passphrase).toString("base64"));
      assert.equal(options.headers["Content-Type"],"text/plain");
      assert.equal(options.redirect,"error");
      return {status};
    });
    assert.equal(success,status===200);
  }
});

test("remembered access is scoped to the site and both API URLs and removed on sign-out", t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  });
  const data = new Map();
  Object.defineProperty(globalThis, "localStorage", {configurable:true,value:{
    setItem:(k,v)=>data.set(k,v), getItem:k=>data.get(k), removeItem:k=>data.delete(k)
  }});
  const login = browserSignIn(url,"expenses","/app/");
  assert.equal(login.remembered(),false);
  login.remember();
  assert.equal(browserSignIn(url,"expenses","/app/").remembered(),true);
  assert.equal(browserSignIn(url,"expenses","/other/").remembered(),false);
  assert.equal(browserSignIn(url,"other","/app/").remembered(),false);
  assert.equal(browserSignIn(url+"2","expenses","/app/").remembered(),false);
  assert.equal(browserSignIn(undefined,"expenses","/app/").remembered(),false);
  login.forget();
  assert.equal(login.remembered(),false);
  assert.equal(data.size,0);
  Object.defineProperty(globalThis, "localStorage", {configurable:true,get(){throw Error("blocked")}});
  login.remember();
  assert.equal(login.remembered(),false);
  login.forget();
});

test("access expires exactly seven days after login, including across reloads", t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  });
  let saved = JSON.stringify([url,"expenses"]);
  Object.defineProperty(globalThis, "localStorage", {configurable:true,value:{
    setItem:(_,value)=>{saved=value}, getItem:()=>saved
  }});
  const login = browserSignIn(url,"expenses","/");
  assert.equal(login.remembered(),false);
  const start = Date.now();
  const now = t.mock.method(Date,"now",()=>start);
  const expiry = login.remember();
  assert.equal(expiry,start + 7*86400000);
  now.mock.mockImplementation(()=>expiry-1);
  assert.equal(browserSignIn(url,"expenses","/").expiresAt(),expiry);
  now.mock.mockImplementation(()=>expiry);
  assert.equal(login.remembered(),false);
  now.mock.mockImplementation(()=>start-1);
  assert.equal(login.remembered(),false);
});
