import type { FastifyInstance, FastifyRequest, RouteShorthandOptions } from "fastify"
import {  getGtfsVersion } from "../utils/schedule.ts";
import sql from "../utils/database.ts";

interface ListStopsQuery {
    x1?: number,
    x2?: number,
    y1?: number,
    y2?: number,
    stopId?: string,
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
                    locationType: { type: "string" },
                    coordinates: {
                        type: "array",
                        items: { type: "number" }
                    },
                }
            }
        }
    }
  }
}

async function endpoint(request: FastifyRequest<{Querystring: ListStopsQuery}>) {
    const gtfsVersion = await getGtfsVersion(new Date());
    const { x1, x2, y1, y2, stopId } = request.query;

    const rows = await sql`SELECT stop_id, stop_code, stop_name, stop_lon, stop_lat, location_type FROM stop_locations
        WHERE gtfs_version = ${gtfsVersion}
        AND stop_lon BETWEEN SYMMETRIC ${x1 || -76.5} AND ${x2 || -75}
        AND stop_lat BETWEEN SYMMETRIC ${y1 || 45} AND ${y2 || 45.6}
        ${stopId ? sql`AND stop_id = ${stopId}` : sql``}`;
        // these default values are in case the inputs (latitude-longitude) aren't specified
        // in which case we draw a box around ottawa that captures *all* bus stops
    
    return rows.map((r) => ({
        id: r.stop_id,
        code: r.stop_code,
        name: r.stop_name,
        coordinates: [r.stop_lon, r.stop_lat],
        locationType: r.location_type,
    }));
}

export function createListStopsEndpoint(server: FastifyInstance) {
    server.get<{Querystring: ListStopsQuery}>('/api/stops', opts, endpoint);
}
