// Всё, что нужно VortexGram Web, в одном файле для браузера.
export { TelegramClient, Api, sessions, extensions } from "telegram";
export * as events from "telegram/events";
export { CustomFile } from "telegram/client/uploads";
export { Buffer } from "buffer";
export { default as qrcode } from "qrcode-generator";
