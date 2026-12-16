@echo off
rem Build the native/CUDA extensions for RTX 50xx (Blackwell, sm_120) on Windows.
rem Needs: VS 2022 C++ build tools, the forge3d conda env with cuda-toolkit 12.8.
setlocal
set ENV=%USERPROFILE%\miniconda3\envs\forge3d
set PY=%ENV%\python.exe
set ROOT=%~dp0..
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat" >nul || exit /b 1
set CUDA_HOME=%ENV%\Library
set CUDA_PATH=%ENV%\Library
set PATH=%ENV%\Library\bin;%PATH%
rem conda's cuda-cccl puts libcu++ (nv/target, cuda/std) under targets\x64
set INCLUDE=%ENV%\Library\include\targets\x64;%INCLUDE%
set LIB=%ENV%\Library\lib;%LIB%
set TORCH_CUDA_ARCH_LIST=12.0
set DISTUTILS_USE_SDK=1
set MAX_JOBS=6

echo == hunyuan custom_rasterizer
%PY% -m pip install --no-build-isolation -v "%ROOT%\third_party\Hunyuan3D-2\hy3dgen\texgen\custom_rasterizer" || exit /b 1
echo == hunyuan differentiable_renderer (mesh_processor)
pushd "%ROOT%\third_party\Hunyuan3D-2\hy3dgen\texgen\differentiable_renderer"
%PY% setup.py build_ext --inplace || exit /b 1
popd
echo == sf3d texture_baker
%PY% -m pip install --no-build-isolation -v "%ROOT%\third_party\stable-fast-3d\texture_baker" || exit /b 1
echo == sf3d uv_unwrapper
%PY% -m pip install --no-build-isolation -v "%ROOT%\third_party\stable-fast-3d\uv_unwrapper" || exit /b 1
echo == ALL OK
