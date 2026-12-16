import sys, zipfile, bpy
from bl_ext.user_default.mpfb.services import LocationService, AssetService
d = LocationService.get_user_data()
with zipfile.ZipFile(sys.argv[-1]) as z:
    bad = [n for n in z.namelist() if n.startswith('/') or '..' in n]
    assert not bad, bad
    z.extractall(d)
AssetService.update_all_asset_lists()
print("PACKDIR", d)
print("SYSOK", AssetService.check_if_modern_makehuman_system_assets_installed())
