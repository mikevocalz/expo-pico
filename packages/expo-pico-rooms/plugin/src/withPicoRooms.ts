import { ConfigPlugin } from '@expo/config-plugins';
import { withPicoFlavorPermission } from '@expo-pico/core/plugin';

export const PICO_SOCIAL_PERMISSION = 'com.picovr.platform.permission.SOCIAL';

/**
 * Config plugin for expo-pico-rooms.
 *
 * Declares the PICO social permission for the friends-and-rooms feed, the
 * same one expo-pico-social declares. Core routes it to the pico flavor
 * manifest when one exists and to the main manifest otherwise. Flavors and
 * Maven repos belong to core.
 */
const withPicoRooms: ConfigPlugin<void> = (config) =>
  withPicoFlavorPermission(config, PICO_SOCIAL_PERMISSION);

export default withPicoRooms;
