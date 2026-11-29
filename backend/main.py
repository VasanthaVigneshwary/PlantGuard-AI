import os
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from routes.plant import router as plant_router
from database import get_connection
from services.database_service import (
    get_all_crops,
    get_all_diseases,
    get_disease_details,
    source_details_from_row,
)
from upload_rate_limit import SlidingWindowRateLimiter

app = FastAPI(title="Plant Guard AI API", version="2.0.0")
upload_limit = SlidingWindowRateLimiter(
    limit=int(os.getenv("UPLOAD_RATE_LIMIT_PER_MINUTE", "30")),
    window_seconds=60,
)
MAX_UPLOAD_REQUEST_BYTES = 10 * 1024 * 1024 + 256 * 1024


@app.middleware("http")
async def protect_image_uploads(request: Request, call_next):
    if request.method == "POST" and request.url.path == "/api/upload":
        raw_length = request.headers.get("content-length")
        if raw_length is not None:
            try:
                content_length = int(raw_length)
            except ValueError:
                return JSONResponse(status_code=400, content={"detail": "Invalid Content-Length header."})
            if content_length < 0 or content_length > MAX_UPLOAD_REQUEST_BYTES:
                return JSONResponse(status_code=413, content={"detail": "Upload request is too large."})

        # Do not trust X-Forwarded-For here: only use the address supplied by
        # the ASGI server, avoiding trivial client-side header spoofing.
        client_key = request.client.host if request.client else "unknown-client"
        allowed, retry_after = upload_limit.check(client_key)
        if not allowed:
            return JSONResponse(
                status_code=429,
                content={"detail": "Too many image uploads. Please wait before trying again."},
                headers={"Retry-After": str(retry_after), "Cache-Control": "no-store"},
            )
    return await call_next(request)


# --------------------------------------------------
# CORS CONFIGURATION
# --------------------------------------------------

cors_origins_env = os.getenv("CORS_ORIGINS", "")
configured_origins = [
    origin.strip()
    for origin in cors_origins_env.split(",")
    if origin.strip()
]
if "*" in configured_origins:
    raise RuntimeError("CORS_ORIGINS must list explicit origins; wildcard origins are not supported.")

allowed_origins = list(dict.fromkeys([
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    *configured_origins,
]))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# PLANT API
# --------------------------------------------------

app.include_router(
    plant_router,
    prefix="/api"
)


# --------------------------------------------------
# HOME
# --------------------------------------------------

@app.get("/")
def home():

    return {
        "message": "Plant Guard AI Backend is Running 🌱"
    }


# --------------------------------------------------
# DATABASE TEST
# --------------------------------------------------

@app.get("/api/db-test")
def database_test():

    connection = get_connection()

    cursor = connection.cursor()
    cursor.execute("SELECT current_database();")

    database_name = cursor.fetchone()[0]

    cursor.close()
    connection.close()

    return {
        "message": "PostgreSQL connection successful! ✅",
        "database": database_name
    }
# --------------------------------------------------
# CROPS
# --------------------------------------------------

@app.get("/api/crops")
def get_crops():

    crops = get_all_crops()

    return {
        "count": len(crops),
        "crops": [
            {
                "id": crop[0],
                "name": crop[1],
                "scientific_name": crop[2],
                "description": crop[3]
            }
            for crop in crops
        ]
    }
@app.get("/api/diseases")
def get_diseases():

    diseases = get_all_diseases()

    return {
        "count": len(diseases),
        "diseases": [
            {
                "id": disease[0],
                "name": disease[1],
                "crop_name": disease[2],
                "description": disease[3],
                "source_url": disease[4],
                "verified": disease[5],
                "source": source_details_from_row(disease, (4, 6, 7, 8, 9, 10)),
            }
            for disease in diseases
        ]
    }
@app.get("/api/diseases/{disease_id}")
def get_disease(disease_id: int):

    disease_data = get_disease_details(disease_id)

    if disease_data is None:
        return {
            "error": "Disease not found"
        }

    disease = disease_data["disease"]

    # Group application rates under their treatment
    treatments = {}

    for row in disease_data["treatments"]:

        treatment_id = row[0]

        if treatment_id not in treatments:
            treatments[treatment_id] = {
                "id": row[0],
                "name": row[1],
                "type": row[2],
                "description": row[3],
                "instructions": row[4],
                "precautions": row[5],
                "source_url": row[12] if len(row) > 12 else None,
                "verified": bool(row[13]) if len(row) > 13 else False,
                "source": source_details_from_row(row, (12, 14, 15, 16, 17, 18)),
                "disease_id": disease[0],
                "application_rates": []
            }

        # Add application rate if one exists
        if row[6] is not None:
            rate_source = source_details_from_row(row, (20, 22, 23, 24, 25, 26))
            if rate_source is None or not row[28]:
                continue
            treatments[treatment_id]["application_rates"].append({
                "id": row[6],
                "application_method": row[7],
                "measurement_unit": row[8],
                "measurement_unit_key": row[8],
                "rate": float(row[9]) if row[9] is not None else None,
                "basis": row[10],
                "basis_key": row[10],
                "notes": row[11],
                "verified": True,
                "product_formulation": row[28],
                "source_url": rate_source["url"],
                "source": rate_source,
                "disease_id": disease[0],
            })

    return {
        "id": disease[0],
        "disease_id": disease[0],
        "name": disease[1],
        "crop_name": disease[2],
        "description": disease[3],
        "source_url": disease[4] if len(disease) > 4 else None,
        "verified": bool(disease[5]) if len(disease) > 5 else False,
        "source": source_details_from_row(disease, (4, 6, 7, 8, 9, 10)),

        "symptoms": [
            {
                "id": symptom[0],
                "name": symptom[1],
                "description": symptom[2],
                "source_url": symptom[3] if len(symptom) > 3 else None,
                "verified": bool(symptom[4]) if len(symptom) > 4 else False,
                "source": source_details_from_row(symptom, (3, 5, 6, 7, 8, 9)),
                "disease_id": disease[0],
            }
            for symptom in disease_data["symptoms"]
        ],

        "causes": [
            {
                "id": cause[0],
                "name": cause[1],
                "description": cause[2],
                "source_url": cause[3] if len(cause) > 3 else None,
                "verified": bool(cause[4]) if len(cause) > 4 else False,
                "source": source_details_from_row(cause, (3, 5, 6, 7, 8, 9)),
                "disease_id": disease[0],
            }
            for cause in disease_data["causes"]
        ],

        "prevention": [
            {
                "id": item[0],
                "title": item[1],
                "description": item[2],
                "source_url": item[3] if len(item) > 3 else None,
                "verified": bool(item[4]) if len(item) > 4 else False,
                "source": source_details_from_row(item, (3, 5, 6, 7, 8, 9)),
                "disease_id": disease[0],
            }
            for item in disease_data["prevention"]
        ],

        "treatments": list(treatments.values())
    }
