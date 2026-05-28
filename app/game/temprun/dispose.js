/**
 * game/dispose.js
 * ------------------------------------------------------------
 * Three.js 资源释放工具。
 *
 * 移动端尤其要注意释放资源，否则页面反复进入/退出后，
 * GPU 内存可能越来越高，最后黑屏或崩溃。
 */

/**
 * 递归释放 Object3D 下面的 geometry / material。
 *
 * 注意：这里不释放 texture，因为贴图由 loadGameTextures 统一加载，
 * 在 createTempleRunGame.dispose() 里统一释放，避免重复 dispose。
 */
export function disposeObject3D(object) {
  object.traverse?.((child) => {
    if (child.geometry) child.geometry.dispose();

    if (child.material) {
      const materials = Array.isArray(child.material)
        ? child.material
        : [child.material];

      materials.forEach((material) => {
        material.dispose?.();
      });
    }
  });
}
