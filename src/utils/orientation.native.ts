import Orientation from 'react-native-orientation-locker';

export function lockToPortrait(): void {
  Orientation.lockToPortrait();
}

export function lockToLandscape(): void {
  Orientation.lockToLandscape();
}

export function unlockAllOrientations(): void {
  Orientation.unlockAllOrientations();
}
