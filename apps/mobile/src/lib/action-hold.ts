/** How long the Action Button shows that its action worked, in ms. With 0 the message is a toast and the screen moves on at once (tests). */
let hold = 950;
export const successHold = () => hold;
export const setSuccessHold = (ms: number) => { hold = ms; };
