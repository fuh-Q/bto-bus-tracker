import type { FastifyInstance, FastifyRequest, RouteShorthandOptions } from "fastify"
import {  getGtfsVersion } from "../utils/schedule.ts";
import sql from "../utils/database.ts";

interface ListStopsQuery {
    x1?: number
    x2?: number
    y1?: number
    y2?: number
}

const opts: RouteShorthandOptions = {
  schema: {
    querystring: {
        type: "object",
        properties: {
            x1: { type: "number" },
            x2: { type: "number" },
            y1: { type: "number" },
            y2: { type: "number" },
        }
    },
    response: {
        200: {
            type: "array",
            items: {
                type: "object",
                properties: {
                    id: { type: "string" },
                    code: { type: "string" },
                    name: { type: "string" },
                    lat: { type: "number" },
                    lon: { type: "number" },
                    locationType: { type: "string" },
                }
            }
        }
    }
  }
}

async function endpoint(request: FastifyRequest<{Querystring: ListStopsQuery}>) {
    const gtfsVersion = await getGtfsVersion(new Date());
    const { x1, x2, y1, y2 } = request.query;

    const rows = await sql`SELECT stop_id, stop_code, stop_name, stop_lat, stop_lon, location_type FROM stop_locations
        WHERE gtfs_version = ${gtfsVersion}
        AND stop_lon BETWEEN SYMMETRIC ${x1 || -76.5} AND ${x2 || -75}
        AND stop_lat BETWEEN SYMMETRIC ${y1 || 45} AND ${y2 || 45.6}`;
        // these default values are in case the inputs (latitude-longitude) aren't specified
        // in which case we draw a box around ottawa that captures *all* bus stops
    
    return rows.map((r) => ({
        id: r.stop_id,
        code: r.stop_code,
        name: r.stop_name,
        lat: r.stop_lat,
        lon: r.stop_lon,
        locationType: r.location_type,
    }));
}

export function createListStopsEndpoint(server: FastifyInstance) {
    server.get<{Querystring: ListStopsQuery}>('/api/stops', opts, endpoint);
}
