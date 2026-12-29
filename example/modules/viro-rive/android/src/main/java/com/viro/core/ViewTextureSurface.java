package com.viro.core;

import android.view.Surface;
import android.view.View;

/**
 * Reaches the surface behind an {@link AndroidViewTexture}. Viro keeps the parts
 * used here package-private, which is why this class is in Viro's package.
 */
public final class ViewTextureSurface {
  private ViewTextureSurface() {}

  /** Null until Viro's render thread has created the texture. */
  public static Surface of(AndroidViewTexture texture) {
    return texture.getTextureRenderSurface();
  }

  /** The child a new texture adds to its Viro view. Call right after creating the texture. */
  public static View sinkAddedTo(ViroView view) {
    return (AndroidViewSink) view.getChildAt(view.getChildCount() - 1);
  }
}
