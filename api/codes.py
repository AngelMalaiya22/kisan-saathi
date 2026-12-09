import re

STATE_CODES = {
    "Andhra Pradesh": "AP", "Arunachal Pradesh": "AR", "Assam": "AS", "Bihar": "BR",
    "Chhattisgarh": "CG", "Goa": "GA", "Gujarat": "GJ", "Haryana": "HR",
    "Himachal Pradesh": "HP", "Jharkhand": "JH", "Karnataka": "KA", "Kerala": "KL",
    "Madhya Pradesh": "MP", "Maharashtra": "MH", "Manipur": "MN", "Meghalaya": "ML",
    "Mizoram": "MZ", "Nagaland": "NL", "Odisha": "OD", "Punjab": "PB",
    "Rajasthan": "RJ", "Sikkim": "SK", "Tamil Nadu": "TN", "Telangana": "TG",
    "Tripura": "TR", "Uttar Pradesh": "UP", "Uttarakhand": "UK", "West Bengal": "WB",
    "Delhi": "DL", "Jammu and Kashmir": "JK", "Ladakh": "LA", "Puducherry": "PY",
    "Chandigarh": "CH",
}


def farmer_code(state: str, district: str, seq: int, year: int) -> str:
    st = STATE_CODES.get(state, re.sub(r"[^A-Z]", "", state.upper())[:2] or "XX")
    di = re.sub(r"[^A-Z]", "", district.upper())[:3] or "XXX"
    return f"{st}-{di}-{year}-{seq:05d}"
