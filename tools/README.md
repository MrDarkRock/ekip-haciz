`vendor/lib.js` bu dosyadan üretilir. Yalnızca kütüphane sürümü değişecekse gerekir, oyunun kendisi derleme istemez.

    npm i three@0.188 postprocessing@6.39 n8ao@2.1 @dimforge/rapier3d-compat@0.21 meshoptimizer@1.3 esbuild --legacy-peer-deps
    npx esbuild lib.js --bundle --minify --format=esm --outfile=../vendor/lib.js
