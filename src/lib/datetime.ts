/**
 * The store's timezone, in one place.
 *
 * Every formatter that turns a timestamp into text has to pin this explicitly.
 * Without it `Intl.DateTimeFormat` uses the **host** timezone, so the server
 * (usually UTC) renders `03:45` and the browser in Vietnam renders `10:45` for
 * the same row: React sees two different strings and re-renders the column, and
 * the operator reads times that are seven hours wrong until it does.
 *
 * `store.timezone` is the real source on the server (`Asia/Ho_Chi_Minh` today).
 * The UI pins the same zone as a constant because these formatters run on both
 * sides of the wire and a store setting cannot be read at render time on the
 * client without threading it through every screen.
 */
export const STORE_TIME_ZONE = "Asia/Ho_Chi_Minh";
