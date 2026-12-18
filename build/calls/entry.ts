// Модуль звонков VortexGram Web. Основан на vibecalls и phoneCallState из Telegram Web A (github.com/Ajaxy/telegram-tt), лицензия GPL-3.0.
export {
  joinGroupCall, handleUpdateGroupCallConnection, handleUpdateGroupCallParticipants,
  leaveGroupCall, toggleStream, isStreamEnabled, toggleSpeaker, setVolume, getUserStreams,
} from './src/lib/vibecalls/group/groupCall';
export { joinPhoneCall, processSignalingMessage, stopPhoneCall, toggleStreamP2p, getStreams, getRemoteAudioP2p } from './src/lib/vibecalls/phone/phoneCall';
export {
  createPhoneCallState, setPhoneCallSctpEnabled, destroyPhoneCallState, encodePhoneCallData, decodePhoneCallData,
  drainPhoneCallSignalingData, confirmPhoneCall, verifyPhoneCallKeyFingerprint, acceptPhoneCall, requestPhoneCall,
} from './src/api/gramjs/methods/phoneCallState';
export { EMOJI_DATA, EMOJI_OFFSETS } from './src/util/phoneCallEmojiConstants';
export { isSctpPacket } from './src/api/gramjs/methods/sctpSignaling';
