import type { AppLanguage } from '../types/video.ts';

export interface Translations {
  navDownloader: string;
  navCookiesHtml: string;
  navDesktopApp: string;
  navHistory: string;
  ctaDownloadAll: string;
  ctaPauseQueue: string;
  heroTitle: string;
  heroSubtitle: string;
  inputLabel: string;
  inputPlaceholder: string;
  pasteBtn: string;
  findVideosBtn: string;
  scanningBtn: string;
  sidebarSettings: string;
  qualityLabel: string;
  qualityHd: string;
  qualitySd: string;
  delayLabel: string;
  autoDownloadLabel: string;
  languageLabel: string;
  sidebarSummary: string;
  videosFound: string;
  downloadedCount: string;
  failedCount: string;
  activePage: string;
  recentPages: string;
  noRecentPages: string;
  queueToolbarSearch: string;
  filterAll: string;
  filterQueued: string;
  filterDownloading: string;
  filterCompleted: string;
  filterFailed: string;
  startSequential: string;
  resumeSequential: string;
  pauseSequential: string;
  stopSequential: string;
  retryFailed: string;
  clearQueue: string;
  emptyTitle: string;
  emptyDesc: string;
  emptyActionCookies: string;
  emptyActionDesktop: string;
  statusQueued: string;
  statusResolving: string;
  statusDownloading: string;
  statusCompleted: string;
  statusFailed: string;
  statusPaused: string;
  downloadSingle: string;
  retrySingle: string;
  copyLink: string;
  copied: string;
  removeRow: string;
  loginRequiredHint: string;
  openCookiesHtml: string;
  downloadDesktopFile: string;
  cookiesTitle: string;
  cookiesSubtitle: string;
  cookiesFieldLabel: string;
  cookiesFieldPlaceholder: string;
  saveCookiesBtn: string;
  clearCookiesBtn: string;
  cookiesSavedMsg: string;
  htmlUploadTitle: string;
  htmlUploadDesc: string;
  htmlUploadBtn: string;
  desktopTitle: string;
  desktopSubtitle: string;
  desktopDownloadBtn: string;
  desktopStep1Title: string;
  desktopStep1Desc: string;
  desktopStep2Title: string;
  desktopStep2Desc: string;
  desktopStep3Title: string;
  desktopStep3Desc: string;
  historyTitle: string;
  historySubtitle: string;
  clearHistory: string;
  rescanPage: string;
}

export const TRANSLATIONS: Record<AppLanguage, Translations> = {
  ur: {
    navDownloader: 'Downloader',
    navCookiesHtml: 'Cookies & HTML',
    navDesktopApp: 'Desktop App',
    navHistory: 'History',
    ctaDownloadAll: 'Sab Download Karein',
    ctaPauseQueue: 'Queue Rokein',
    heroTitle: 'Facebook Page Video Downloader',
    heroSubtitle:
      'Facebook page ka link paste karein — software khud-ba-khud tamam videos dhoond kar aik aik kar ke computer par save karega.',
    inputLabel: 'Facebook Page Link',
    inputPlaceholder: 'https://www.facebook.com/pagename/videos',
    pasteBtn: 'Paste',
    findVideosBtn: 'Videos Dhoondein',
    scanningBtn: 'Dhoond raha hai...',
    sidebarSettings: 'Download Settings',
    qualityLabel: 'Video Quality',
    qualityHd: 'Best HD (MP4)',
    qualitySd: 'Standard (SD)',
    delayLabel: 'Har Video Ke Darmiyan Waqfa',
    autoDownloadLabel: 'Scan ke baad khud-ba-khud download shuru karein',
    languageLabel: 'Zaban / Language',
    sidebarSummary: 'Mojooda Page Khulasa',
    videosFound: 'Videos Milin',
    downloadedCount: 'Download Mukammal',
    failedCount: 'Nakaam',
    activePage: 'Page',
    recentPages: 'Hal Hi Ke Pages',
    noRecentPages: 'Abhi tak koi page scan nahi hua.',
    queueToolbarSearch: 'Video title ya ID search karein...',
    filterAll: 'Sab',
    filterQueued: 'Qataar',
    filterDownloading: 'Jari',
    filterCompleted: 'Mukammal',
    filterFailed: 'Nakaam',
    startSequential: 'Aik Aik Kar Ke Download Shuru Karein',
    resumeSequential: 'Download Dobara Chalu Karein',
    pauseSequential: 'Rokein',
    stopSequential: 'Band Karein',
    retryFailed: 'Nakaam Dubara Chalayein',
    clearQueue: 'List Saaf Karein',
    emptyTitle: 'Koi video queue mein nahi hai',
    emptyDesc:
      'Upar input box mein kisi Facebook page ka link paste karein aur "Videos Dhoondein" dabayein. Agar page login mangay to Cookies & HTML tab istemal karein.',
    emptyActionCookies: 'Cookies / Page HTML Dalen',
    emptyActionDesktop: 'PC Desktop App (.py) Download Karein',
    statusQueued: 'Intizar Mein',
    statusResolving: 'Link Tayyar Ho Raha Hai',
    statusDownloading: 'Download Ho Rahi Hai',
    statusCompleted: 'Computer Par Save Ho Gayi',
    statusFailed: 'Download Nakaam',
    statusPaused: 'Ruki Hui',
    downloadSingle: 'Download',
    retrySingle: 'Dobara',
    copyLink: 'Link Copy',
    copied: 'Copy Ho Gaya',
    removeRow: 'Hatayein',
    loginRequiredHint:
      'Facebook ne is page ke liye login manga hai. Apne browser ki cookies paste karein, Page HTML upload karein, ya hamari standalone PC Desktop App chalayein.',
    openCookiesHtml: 'Cookies & HTML Kholen',
    downloadDesktopFile: 'Desktop App (.py) Hasil Karein',
    cookiesTitle: 'Private Pages ke liye Cookies aur Saved HTML',
    cookiesSubtitle:
      'Agar koi Facebook page login mangay ya scroll karne par mazeed videos dikhaye, to aap yahan session cookies ya browser se save ki gayi HTML file de sakte hain.',
    cookiesFieldLabel: 'Facebook Session Cookies (Sirf mojooda session ke liye)',
    cookiesFieldPlaceholder: 'c_user=1000...; xs=24%3A... (ya Netscape cookies.txt paste karein)',
    saveCookiesBtn: 'Cookies Mehfooz Karein',
    clearCookiesBtn: 'Cookies Saaf Karein',
    cookiesSavedMsg: 'Cookies active hain — aglay scan mein khud istemal hongi.',
    htmlUploadTitle: 'Saved Facebook Page HTML Upload Karein',
    htmlUploadDesc:
      'Apne browser mein Facebook page kholen, neeche tak scroll karein taake sab videos load ho jayein, phir Ctrl+S daba kar "Webpage, HTML Only" save karein aur file yahan upload karein.',
    htmlUploadBtn: 'HTML File Chunein (.html)',
    desktopTitle: 'Native PC Desktop Application (Windows / macOS / Linux)',
    desktopSubtitle:
      'Agar aap seedha apne computer ke kisi folder mein 100+ videos bina browser limit ke aik aik kar ke download karna chahte hain, to yeh Python desktop application download karein.',
    desktopDownloadBtn: 'PageVault_Desktop.py Download Karein',
    desktopStep1Title: '01. Python aur yt-dlp Install Karein',
    desktopStep1Desc:
      'Apne computer par Python 3 install karein aur terminal ya command prompt mein chalayein: pip install yt-dlp',
    desktopStep2Title: '02. Desktop App Chalayein',
    desktopStep2Desc:
      'Download ki gayi file par double-click karein ya command chalayein: python PageVault_Desktop.py',
    desktopStep3Title: '03. Folder Chunein aur Download Karein',
    desktopStep3Desc:
      'Apna pasandeeda computer folder select karein, Facebook page link paste karein, aur tamam videos aik aik kar ke khud download hoti dekhein.',
    historyTitle: 'Scan History',
    historySubtitle: 'Pichle scan kiye gaye Facebook pages ki fehrist.',
    clearHistory: 'History Saaf Karein',
    rescanPage: 'Dobara Scan Karein',
  },
  en: {
    navDownloader: 'Downloader',
    navCookiesHtml: 'Cookies & HTML',
    navDesktopApp: 'Desktop App',
    navHistory: 'History',
    ctaDownloadAll: 'Download All',
    ctaPauseQueue: 'Pause Queue',
    heroTitle: 'Facebook Page Video Downloader',
    heroSubtitle:
      'Paste a Facebook page link below to automatically discover all videos and download them one by one to your computer.',
    inputLabel: 'Facebook Page Link',
    inputPlaceholder: 'https://www.facebook.com/pagename/videos',
    pasteBtn: 'Paste',
    findVideosBtn: 'Find Videos',
    scanningBtn: 'Scanning...',
    sidebarSettings: 'Download Settings',
    qualityLabel: 'Video Quality',
    qualityHd: 'Best HD (MP4)',
    qualitySd: 'Standard (SD)',
    delayLabel: 'Delay Between Downloads',
    autoDownloadLabel: 'Auto-start sequential download after scan',
    languageLabel: 'Language',
    sidebarSummary: 'Current Page Summary',
    videosFound: 'Videos Found',
    downloadedCount: 'Saved to PC',
    failedCount: 'Failed',
    activePage: 'Page',
    recentPages: 'Recent Pages',
    noRecentPages: 'No pages scanned yet.',
    queueToolbarSearch: 'Filter by title or video ID...',
    filterAll: 'All',
    filterQueued: 'Queued',
    filterDownloading: 'Active',
    filterCompleted: 'Saved',
    filterFailed: 'Failed',
    startSequential: 'Download All One-by-One',
    resumeSequential: 'Resume Queue',
    pauseSequential: 'Pause',
    stopSequential: 'Stop',
    retryFailed: 'Retry Failed',
    clearQueue: 'Clear List',
    emptyTitle: 'No videos in the download queue',
    emptyDesc:
      'Paste any Facebook page URL in the input box above and click Find Videos. For login-protected pages, use the Cookies & HTML tab or export the PC Desktop App.',
    emptyActionCookies: 'Add Cookies / Page HTML',
    emptyActionDesktop: 'Download PC Desktop App (.py)',
    statusQueued: 'Queued',
    statusResolving: 'Resolving Stream',
    statusDownloading: 'Downloading',
    statusCompleted: 'Saved to Computer',
    statusFailed: 'Failed',
    statusPaused: 'Paused',
    downloadSingle: 'Download',
    retrySingle: 'Retry',
    copyLink: 'Copy Link',
    copied: 'Copied',
    removeRow: 'Remove',
    loginRequiredHint:
      'Facebook requested sign-in to read this page. Paste your session cookies, upload a saved page HTML file, or use the standalone PC Desktop App.',
    openCookiesHtml: 'Open Cookies & HTML',
    downloadDesktopFile: 'Get Desktop App (.py)',
    cookiesTitle: 'Session Cookies & Saved Page HTML',
    cookiesSubtitle:
      'For login-protected pages or long infinite-scroll video tabs, provide session cookies or upload the page HTML saved directly from your browser.',
    cookiesFieldLabel: 'Facebook Session Cookies (Kept in memory only)',
    cookiesFieldPlaceholder: 'c_user=1000...; xs=24%3A... (or Netscape cookies.txt format)',
    saveCookiesBtn: 'Apply Cookies',
    clearCookiesBtn: 'Clear Cookies',
    cookiesSavedMsg: 'Cookies active — automatically used on your next scan.',
    htmlUploadTitle: 'Upload Saved Facebook Page HTML',
    htmlUploadDesc:
      'Open the Facebook page in your browser, scroll down to load all videos, press Ctrl+S ("Webpage, HTML Only"), and upload the saved .html file here.',
    htmlUploadBtn: 'Choose HTML File (.html)',
    desktopTitle: 'Native PC Desktop Application (Windows / macOS / Linux)',
    desktopSubtitle:
      'Download a standalone Python desktop GUI app to scan unlimited scrolled pages and save videos directly into any local folder on your computer.',
    desktopDownloadBtn: 'Download PageVault_Desktop.py',
    desktopStep1Title: '01. Install Python & yt-dlp',
    desktopStep1Desc:
      'Ensure Python 3 is installed on your computer, then run: pip install yt-dlp',
    desktopStep2Title: '02. Launch the Desktop App',
    desktopStep2Desc:
      'Double-click the downloaded file or run: python PageVault_Desktop.py',
    desktopStep3Title: '03. Pick Folder & Download Sequentially',
    desktopStep3Desc:
      'Choose any local destination folder, paste the Facebook page link, and let it download every video one by one.',
    historyTitle: 'Scan History',
    historySubtitle: 'Previously scanned Facebook pages stored locally in your browser.',
    clearHistory: 'Clear History',
    rescanPage: 'Scan Again',
  },
};
