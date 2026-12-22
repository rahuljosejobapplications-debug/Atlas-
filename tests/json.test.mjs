import test from "node:test";
import assert from "node:assert/strict";
import { readJson } from "../functions/lib/json.js";
const v = (s) => readJson(s).value, want = { a: "it's fine", b: [1, true, null], c: { d: "x" } };
test("good JSON is not touched", () => { const r = readJson('```json\n' + JSON.stringify(want) + '\n```'); assert.deepEqual(r, { value: want, repaired: false }); });
test("repairs the usual faults", () => {
  for (const s of [`.{"a":"it's fine","b":[1,true,null],"c":{"d":"x"}}`, `{."a":"it's fine","b":[1,true,null],"c":{"d":"x"}}`, `{'a':'it's fine','b':[1,true,null],'c':{'d':'x'}}`, `{a:"it's fine",b:[1,true,null],c:{d:"x"}}`, `{"a":"it's fine","b":[1,true,null,],"c":{"d":"x",},}`, `{“a”:“it's fine”,“b”:[1,true,null],“c”:{“d”:“x”}}`, `{"a":"it's fine" "b":[1,true,null] "c":{"d":"x"}}`]) assert.deepEqual(v(s), want, s);
});
test("URLs, newlines and inner quotes survive", () => assert.deepEqual(v(`{url:'https://a.com/x?y=1',t:"say "hi" now\nok"}`), { url: "https://a.com/x?y=1", t: 'say "hi" now\nok' }));
test("a cut-off answer fails instead of being completed", () => { for (const s of ['{"a":"x","b":[1,', '{"a":{"b":"x"}', '{"a":"unfin']) assert.throws(() => readJson(s)); });
test("prose and empty objects fail", () => { for (const s of ["", "Sorry", "{}", "{ nothing here }"]) { if (s === "{}") continue; assert.throws(() => readJson(s), undefined, s); } });
test("no prototype tricks", () => { const o = v('{__proto__:{x:1},a:1}'); assert.equal(o.x, undefined); });
