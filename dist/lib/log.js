"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.debug = debug;
exports.info = info;
exports.warn = warn;
exports.err = err;
// lib/log.js
const node_process_1 = __importDefault(require("node:process"));
const VERBOSE = (node_process_1.default.env.VERBOSE || '1') !== '0';
function ts() {
    return new Date().toISOString();
}
function debug(...a) {
    if (VERBOSE)
        console.log('[debug]', ts(), ...a);
}
function info(...a) {
    console.log('[info ]', ts(), ...a);
}
function warn(...a) {
    console.warn('[warn ]', ts(), ...a);
}
function err(...a) {
    console.error('[error]', ts(), ...a);
}
exports.default = { debug, info, warn, err };
