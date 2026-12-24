"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PICO_SOCIAL_PERMISSION = void 0;
const plugin_1 = require("@expo-pico/core/plugin");
exports.PICO_SOCIAL_PERMISSION = 'com.picovr.platform.permission.SOCIAL';
/**
 * Config plugin for expo-pico-rooms.
 *
 * Declares the PICO social permission for the friends-and-rooms feed, the
 * same one expo-pico-social declares. Core routes it to the pico flavor
 * manifest when one exists and to the main manifest otherwise. Flavors and
 * Maven repos belong to core.
 */
const withPicoRooms = (config) => (0, plugin_1.withPicoFlavorPermission)(config, exports.PICO_SOCIAL_PERMISSION);
exports.default = withPicoRooms;
//# sourceMappingURL=withPicoRooms.js.map