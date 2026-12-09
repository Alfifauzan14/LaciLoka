import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { FeedbackHost } from './src/components/common/FeedbackHost';
import { RootNavigator } from './src/navigation/RootNavigator';
import { FontsReadyContext } from './src/store/fontsReadyContext';
import { lockToPortrait } from './src/utils/orientation';

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  useEffect(() => {
    lockToPortrait();
  }, []);

  const fontsReady = fontsLoaded || Boolean(fontError);

  return (
    <FontsReadyContext.Provider value={fontsReady}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <RootNavigator />
        <FeedbackHost />
      </SafeAreaProvider>
    </FontsReadyContext.Provider>
  );
}
