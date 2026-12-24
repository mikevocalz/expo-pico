package com.margelo.nitro.expopico.picocore

/**
 * The arguments of `ViroViewOpenXR.setFoveationLevel(int level, boolean
 * dynamic)` in the mikevocalz/virocore fork.
 *
 * The renderer applies [level] through XR_FB_foveation: 0 off, 1 low, 2 medium,
 * 3 high. With [dynamic] the headset may lower the level while the GPU has
 * headroom, and [level] is the most it applies.
 */
internal data class ViroFoveation(val level: Int, val dynamic: Boolean)
