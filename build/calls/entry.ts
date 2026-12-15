// Модуль звонков VortexGram Web. Основан на vibecalls из Telegram Web A (github.com/Ajaxy/telegram-tt), лицензия GPL-3.0.
export {
  joinGroupCall, handleUpdateGroupCallConnection, handleUpdateGroupCallParticipants,
  leaveGroupCall, toggleStream, isStreamEnabled, toggleSpeaker, setVolume, getUserStreams,
} from './src/lib/vibecalls/group/groupCall';
