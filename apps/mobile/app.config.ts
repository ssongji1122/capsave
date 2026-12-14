import { ExpoConfig, ConfigContext } from 'expo/config';

const { getIosUrlSchemeGroups } = require('./config/google-oauth');

const savePhotosPermission = '만든 취향 카드를 사진에 저장합니다.';
const photosPermission = '새 스크린샷을 자동으로 가져와 정리합니다. 카메라 사진은 가져오지 않습니다.';

const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
const iosUrlSchemeGroups = getIosUrlSchemeGroups(googleIosClientId);

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Scrave',
  slug: 'scrave',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'scrave',
  userInterfaceStyle: 'light',
  splash: {
    image: './assets/images/splash-icon.png',
    resizeMode: 'contain',
    backgroundColor: '#FFFFFF',
  },
  ios: {
    supportsTablet: true,
    infoPlist: {
      CFBundleURLTypes: [
        ...iosUrlSchemeGroups.map((urlSchemes: string[]) => ({
          CFBundleURLSchemes: urlSchemes,
        })),
      ],
      NSPhotoLibraryUsageDescription: photosPermission,
      NSPhotoLibraryAddUsageDescription: savePhotosPermission,
      LSApplicationQueriesSchemes: [
        'nmap',
        'kakaomap',
        'comgooglemaps',
        'tmap',
      ],
    },
    // 체크인된 ios/ 네이티브 프로젝트(pbxproj)와 일치해야 한다.
    // com.scrave.app 전환은 Apple Developer 등록 + prebuild 재생성과 함께 진행할 것.
    bundleIdentifier: 'com.anonymous.scrave',
  },
  android: {
    adaptiveIcon: {
      backgroundColor: '#FFFFFF',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    permissions: [],
  },
  web: {
    bundler: 'metro',
    output: 'static',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-font',
    'expo-image',
    'expo-sqlite',
    ['expo-media-library', { photosPermission, savePhotosPermission, granularPermissions: ['photo'] }],
    'expo-secure-store',
    'expo-web-browser',
    [
      'expo-image-picker',
      {
        photosPermission,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    openaiApiKey: process.env.OPENAI_API_KEY,
    serverUrl: process.env.SCRAVE_SERVER_URL,
    aiProvider: process.env.AI_PROVIDER,
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    googleClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID,
    googleIosClientId,
    kakaoJsKey: process.env.EXPO_PUBLIC_KAKAO_JS_KEY,
    kakaoRestApiKey: process.env.EXPO_PUBLIC_KAKAO_REST_API_KEY,
  },
});
