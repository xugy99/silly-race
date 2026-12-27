#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
read -ra all <<< "$(node --input-type=module -e 'import {VEHICLE_ASSETS} from "../assets/vehicles/catalog.mjs";console.log(Object.keys(VEHICLE_ASSETS).join(" "))')"
read -ra detailed <<< "$(node --input-type=module -e 'import {detailedModelKeys} from "../assets/vehicles/catalog.mjs";console.log(detailedModelKeys.join(" "))')"
python3 Tools/export_web_car.py "${WEB_GAME:-..}" "${all[@]}"
for key in "${detailed[@]}"; do
  OCTANE_CAR_OUTPUT="$root/GeneratedInput/shared-validation/$key" bash Tools/blender.sh Tools/cars/web_car.py -- "$key"
done
python3 Tools/ue.py verify-shared "${detailed[@]}"
