import { ExpoConfig, ConfigContext } from 'expo/config';

const { getIosUrlSchemeGroups } = require('./config/google-oauth');

const savePhotosPermission = '만든 취향 카드를 사진에 저장합니다.';
const locationPermission = '저장한 장소 중 지금 위치에서 가까운 곳을 거리순으로 보여 주기 위해 위치를 사용해요. 위치는 이 기기에서만 쓰고 서버에 보내지 않아요.';
const photosPermission = '선택한 범위에 따라 스크린샷이나 사진을 기기 안에서 모아 보여 드립니다.';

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
      NSLocationWhenInUseUsageDescription: locationPermission,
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
    ['expo-location', { locationWhenInUsePermission: locationPermission, isIosBackgroundLocationEnabled: false, isAndroidBackgroundLocationEnabled: false }],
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
