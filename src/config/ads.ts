export interface BannerAdConfig {
  id: string;
  key: string;
  width: number;
  height: number;
  src: string;
  label: string;
}

export const AD_NETWORK_CONFIG = {
  popunderSrc: 'https://afders.org/1/19d557e727918275cc44354542e346e8',
  socialBarSrc: 'https://bicea.org/14/d0c00afd05400ee9bfd48804ea4dfa02',
  nativeBanner: {
    containerId: 'container-ef28eb84e4528e12685929a395e794cc',
    src: 'https://bicea.org/21/ef28eb84e4528e12685929a395e794cc',
  },
  directLinkUrl: 'https://arwf.org/4/56973664e89b89c393e3512b2a934443',
  directLinks: [
    {
      id: 'sponsor-1',
      labelEn: 'Sponsor Ad 1',
      labelUr: 'اسپانسر لنک 1',
      url: 'https://arwf.org/4/56973664e89b89c393e3512b2a934443',
    },
    {
      id: 'sponsor-2',
      labelEn: 'Sponsor Ad 2',
      labelUr: 'اسپانسر لنک 2',
      url: 'https://asiafilm.org/4/3601bc0200a592942f6c7d764176e0c2',
    },
    {
      id: 'sponsor-3',
      labelEn: 'Sponsor Ad 3',
      labelUr: 'اسپانسر لنک 3',
      url: 'https://full-measure.org/4/8fb28a6133dedff6518f1411c83b4564',
    },
    {
      id: 'sponsor-4',
      labelEn: 'Sponsor Ad 4',
      labelUr: 'اسپانسر لنک 4',
      url: 'https://full-measure.org/4/0ea9a9cedeb1547a68ac82299a6cda9f',
    },
  ],
  banners: {
    leaderboard728x90: {
      id: 'leaderboard728x90',
      key: '29476487fac9abfeaf8ea46d02bdabd7',
      width: 728,
      height: 90,
      src: 'https://bicea.org/22/29476487fac9abfeaf8ea46d02bdabd7',
      label: '728×90 Banner',
    },
    banner468x60: {
      id: 'banner468x60',
      key: '362bfafad1a2c27fcadb6c10a668e480',
      width: 468,
      height: 60,
      src: 'https://bicea.org/22/362bfafad1a2c27fcadb6c10a668e480',
      label: '468×60 Banner',
    },
    mobileBanner320x50: {
      id: 'mobileBanner320x50',
      key: 'f39b6611443579784b63b48dcffc08f3',
      width: 320,
      height: 50,
      src: 'https://bicea.org/22/f39b6611443579784b63b48dcffc08f3',
      label: '320×50 Banner',
    },
    rectangle300x250: {
      id: 'rectangle300x250',
      key: 'e96621aadaf86fc51b0aa267a2441a8f',
      width: 300,
      height: 250,
      src: 'https://bicea.org/22/e96621aadaf86fc51b0aa267a2441a8f',
      label: '300×250 Banner',
    },
    skyscraper160x300: {
      id: 'skyscraper160x300',
      key: '7772f566f40ce189ea24f227aa9697f0',
      width: 160,
      height: 300,
      src: 'https://bicea.org/22/7772f566f40ce189ea24f227aa9697f0',
      label: '160×300 Skyscraper',
    },
    skyscraper160x600: {
      id: 'skyscraper160x600',
      key: '9307992d709101262bd5bc32635ea66f',
      width: 160,
      height: 600,
      src: 'https://bicea.org/22/9307992d709101262bd5bc32635ea66f',
      label: '160×600 Skyscraper',
    },
  } satisfies Record<string, BannerAdConfig>,
} as const;

export type BannerAdId = keyof typeof AD_NETWORK_CONFIG.banners;

// Minimal double-tap guard so every app open, feature open, and close shows the 30s ad
export const AD_INTERSTITIAL_COOLDOWN_MS = 1_500;
export const AD_INTERSTITIAL_SKIP_SECONDS = 30;
export const AD_WATCH_MIN_SECONDS = 15;
export const AD_WATCH_REWARD_CREDITS = 2;
