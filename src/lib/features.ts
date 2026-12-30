// Parts of the app that are built but closed for now. Nothing is deleted:
// change to true and the screens come back as they were.
export const CHATS_OPEN: boolean = false;
export const COMMUNITIES_OPEN: boolean = false;

/** The first screen after signing in, without the language. */
export const HOME_PATH = CHATS_OPEN ? "" : "/my-info";
