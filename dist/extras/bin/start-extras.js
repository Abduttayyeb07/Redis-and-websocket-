"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// extras/bin/start-extras.js
const twitter_profiles_js_1 = require("../jobs/twitter-profiles.js");
const EVERY_MINUTES = Number(process.env.EXTRAS_POLL_MIN || 60);
async function tick() {
    try {
        await (0, twitter_profiles_js_1.main)();
    }
    catch (e) {
        console.error("twitter-profiles error:", e);
    }
}
(async () => {
    console.log(`[extras] starting; poll every ${EVERY_MINUTES} min`);
    await tick(); // run once at boot
    setInterval(tick, EVERY_MINUTES * 60 * 1000);
})();
