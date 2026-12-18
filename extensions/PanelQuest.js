/**
 * PanelQuest.js
 * Client for delegating quest EXECUTION to the bot-panel. Payment stays in
 * arnto-auto; when a run should start, we call the panel's external quest API and
 * the panel sends quest events back over Discord ("quest.event", extensions/panelLink.js).
 *
 * Enabled only when PANEL_QUEST=true and PANEL_API_URL/PANEL_API_KEY are set.
 */

const axios = require("axios");

const BASE = () => process.env.PANEL_API_URL;
const KEY = () => process.env.PANEL_API_KEY;

function isEnabled() {
    return process.env.PANEL_QUEST === "true" && !!BASE() && !!KEY();
}

function _headers() {
    return { "Content-Type": "application/json", "x-api-key": KEY() };
}

async function preview(token, userAgent = null) {
    const res = await axios.post(
        `${BASE()}/api/external/quests/preview`,
        { token, ...(userAgent ? { userAgent } : {}) },
        { headers: _headers(), timeout: 20000, validateStatus: () => true },
    );
    if (res.status >= 400) {
        const e = new Error(res.data?.error || `preview failed (${res.status})`);
        e.tokenDead = res.status === 401;
        throw e;
    }
    return res.data; // { accountId, username, quests }
}

/**
 * Start running quests on the panel for this token.
 * @param {{token,userAgent?,mode?,selectedQuestIds?,ref?,order?}} opts  ref = arnto userId (echoed in webhooks)
 *   userAgent = the account's own Discord client UA; the panel uses it in place of its
 *   built-in one so the token survives longer (an older panel ignores it).
 *   order = { id, price, reseller } — the payment this run is for: the panel puts it in
 *   the shop's books (Orders) at that price. Without it (a fresh token for a run already
 *   paid) the panel goes on with the order it has. An older panel ignores it.
 */
async function start({ token, userAgent, mode = "select", selectedQuestIds = [], ref, order }) {
    const res = await axios.post(
        `${BASE()}/api/external/quests/start`,
        { token, ...(userAgent ? { userAgent } : {}), mode, selectedQuestIds, ref: ref ?? null, ...(order ? { order } : {}) },
        { headers: _headers(), timeout: 20000, validateStatus: () => true },
    );
    if (res.status >= 400) {
        const e = new Error(res.data?.error || `start failed (${res.status})`);
        e.tokenDead = res.status === 401;
        throw e;
    }
    return res.data; // { accountId, status, ... }
}

/** expiresAt = moving a plan in that ran here: the panel adds the time left until
 *  then instead of `months` (an older panel ignores it and uses months). `order` as in
 *  start() — only for a purchase, never with expiresAt (the move is not one).
 *  `orders` = with the move: the payments made while the plan ran here
 *  ({ id, price, reseller, months, paidAt }), which the panel books in the shop's
 *  Orders; the answer's `ordersBooked` says how many it holds (an older panel ignores
 *  them and answers none). */
async function activateMonthly({ token, userAgent, months = 1, ref, expiresAt, order, orders }) {
    const res = await axios.post(
        `${BASE()}/api/external/quests/monthly`,
        {
            token,
            ...(userAgent ? { userAgent } : {}),
            months,
            ref: ref ?? null,
            ...(expiresAt ? { expiresAt } : {}),
            ...(order ? { order } : {}),
            ...(orders?.length ? { orders } : {}),
        },
        { headers: _headers(), timeout: 20000, validateStatus: () => true },
    );
    if (res.status >= 400) {
        const e = new Error(res.data?.error || `monthly failed (${res.status})`);
        e.tokenDead = res.status === 401;
        throw e;
    }
    return res.data; // { accountId, username, monthlyExpiresAt, months }
}

/** Accounts for a buyer (ref = userId): { single:[], monthly:[] } */
async function listByRef(ref) {
    return axios
        .get(`${BASE()}/api/external/quests`, {
            headers: _headers(),
            params: { ref },
            timeout: 10000,
        })
        .then((r) => r.data)
        .catch(() => ({ single: [], monthly: [] }));
}

async function stop(accountId) {
    return axios
        .post(`${BASE()}/api/external/quests/${accountId}/stop`, {}, { headers: _headers(), timeout: 10000 })
        .then((r) => r.data)
        .catch(() => null);
}

async function status(accountId) {
    return axios
        .get(`${BASE()}/api/external/quests/${accountId}`, { headers: _headers(), timeout: 10000 })
        .then((r) => r.data)
        .catch(() => null);
}

module.exports = { isEnabled, preview, start, activateMonthly, listByRef, stop, status };
