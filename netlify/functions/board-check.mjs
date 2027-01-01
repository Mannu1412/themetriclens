/* Reads the feeds of the private board every hour from 7 am to 11 pm in India. Does nothing until the board has settings. */
import { readKey, connect } from '../lib/google.mjs';
import { check } from '../lib/board.mjs';
export default async () => { const key = readKey(); console.log('board:', JSON.stringify(key ? await check(await connect(key)) : null)); };
export const config = { schedule: '30 1-17 * * *' };
