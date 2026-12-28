const DICT = {
  en: {
    eyebrow: 'LEVEL 1 · CAMPAIGN',
    drive: 'SELECT LEVEL / PLAY',
    garage: 'GARAGE',
    profile: 'PROFILE',
    settings: 'SETTINGS',
    leaderboard: 'LEADERBOARD',
    paused: 'PAUSED',
    resume: 'Resume',
    changeMode: 'Change Mode',
    openGarage: 'Open Garage',
    restart: 'Restart',
    refuel: 'Refuel',
    repair: 'Repair',
    mainMenu: 'Main Menu',
    selectMode: 'SELECT MODE',
    playerProfile: 'PLAYER PROFILE',
    timeOfDay: 'Time of Day',
    weather: 'Weather',
    graphicsQuality: 'Graphics Quality',
    masterVolume: 'Master Volume',
    cameraSens: 'Camera Sensitivity',
    steerSens: 'Steering Sensitivity',
    touchLayout: 'Touch Layout',
    buttons: 'Buttons',
    wheel: 'Steering Wheel',
    language: 'Language',
    fullscreen: 'Fullscreen',
    exitFullscreen: 'Exit Fullscreen',
    cloudSync: 'Cloud Save',
    signInGoogle: 'Sign in with Google',
    signOut: 'Sign Out',
    syncNow: 'Sync Now',
    mute: 'Mute',
    unmute: 'Unmute',
    loadingWorld: 'Building open-world terrain...',
    loadingVehicles: 'Preparing 4×4 fleet...',
    loadingWeather: 'Syncing sky & dynamic weather...',
    loadingReady: 'Ready to roll!',
  },
  hi: {
    eyebrow: 'ओपन वर्ल्ड 4×4',
    drive: 'ड्राइव करें',
    garage: 'गैराज',
    profile: 'प्रोफ़ाइल',
    settings: 'सेटिंग्स',
    leaderboard: 'लीडरबोर्ड',
    paused: 'रुका हुआ',
    resume: 'जारी रखें',
    changeMode: 'मोड बदलें',
    openGarage: 'गैराज खोलें',
    restart: 'फिर से शुरू',
    refuel: 'ईंधन भरें',
    repair: 'मरम्मत करें',
    mainMenu: 'मुख्य मेनू',
    selectMode: 'मोड चुनें',
    playerProfile: 'खिलाड़ी प्रोफ़ाइल',
    timeOfDay: 'दिन का समय',
    weather: 'मौसम',
    graphicsQuality: 'ग्राफ़िक्स क्वालिटी',
    masterVolume: 'मास्टर वॉल्यूम',
    cameraSens: 'कैमरा सेंसिटिविटी',
    steerSens: 'स्टीयरिंग सेंसिटिविटी',
    touchLayout: 'टच कंट्रोल लेआउट',
    buttons: 'बटन',
    wheel: 'स्टीयरिंग व्हील',
    language: 'भाषा',
    fullscreen: 'फुल स्क्रीन',
    exitFullscreen: 'फुल स्क्रीन बंद',
    cloudSync: 'क्लाउड सेव',
    signInGoogle: 'Google से साइन इन',
    signOut: 'साइन आउट',
    syncNow: 'सिंक करें',
    mute: 'म्यूट',
    unmute: 'अनम्यूट',
    loadingWorld: 'ओपन-वर्ल्ड टेरेन बन रहा है...',
    loadingVehicles: '4×4 जीप तैयार हो रही हैं...',
    loadingWeather: 'आसमान और मौसम सेट हो रहा है...',
    loadingReady: 'तैयार!',
  },
};

/**
 * Lightweight English / Hindi localization helper with instant live switching.
 */
export class I18nManager {
  constructor(initialLang = 'en') {
    this.lang = initialLang === 'hi' ? 'hi' : 'en';
  }

  setLanguage(lang) {
    this.lang = lang === 'hi' ? 'hi' : 'en';
    document.documentElement.lang = this.lang;
    return this.lang;
  }

  t(key) {
    return (DICT[this.lang] && DICT[this.lang][key]) || DICT.en[key] || key;
  }
}
