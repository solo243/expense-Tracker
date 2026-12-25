import {test} from "node:test";
import assert from "node:assert/strict";
import {hash,keyMatches,normalizeUsername,passwordHash,validPassword,verifyPassword} from "../server/auth-core.js";
test("one-time existing key proof and credential validation",()=>{
 const digest=hash("test-only");assert(keyMatches("test-only",digest));assert(!keyMatches("incorrect",digest));assert.equal(normalizeUsername(" Solo.Test "), "solo.test");assert.equal(normalizeUsername("a b"),null);assert(!validPassword("short"));assert(validPassword("test-only-strong-password"))
});
test("password hashes use unique salts and verify without plaintext",async()=>{
 const pass="test-only-strong-password";
 const a=await passwordHash(pass),b=await passwordHash(pass);
 assert.notEqual(a.salt,b.salt);assert.notEqual(a.digest,b.digest);assert(!JSON.stringify(a).includes(pass));assert(await verifyPassword(pass,a));assert(!await verifyPassword("different-password",a));assert(!await verifyPassword(pass,null));
});
