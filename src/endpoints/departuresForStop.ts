import type { FastifyInstance, FastifyRequest, RouteShorthandOptions } from "fastify"
import {  getDateFromTimestamp, getGtfsVersion, getServiceIds } from "../utils/schedule.ts";
import sql from "../utils/database.ts";

interface StopDeparturesQuery {
    stopId: string,
    routeId: string,
    directionId: number,
    date: string,
}

const opts: RouteShorthandOptions = {
  schema: {
    querystring: {
        type: "object",
        properties: {
            stopId: { type: "string" },
            date: { type: "string" },
        }
    }
  }
}

async function endpoint(request: FastifyRequest<{Querystring: StopDeparturesQuery}>) {
    const { stopId } = request.query;
    
    const date = new Date(request.query.date);
    const dayOnlyDate = getDateFromTimestamp(date);
    const gtfsVersion = await getGtfsVersion(dayOnlyDate);
    const serviceIds = await getServiceIds(gtfsVersion, dayOnlyDate);
    
    const rows = await sql`
        WITH service_day_trips AS (
            SELECT route_id, trip_id, trip_headsign, route_direction, block_id, shape_id FROM blocks b WHERE b.gtfs_version = ${gtfsVersion}
            AND b.service_id = ANY(${serviceIds}::text[])
            AND b.route_id NOT IN ('1-350', '2-354', '4-354') -- want buses only
        ),
        flat_results AS (
            SELECT sdt.*, s.departure_time AS departure_time FROM service_day_trips sdt
            INNER JOIN stops s ON s.trip_id = sdt.trip_id
            WHERE s.gtfs_version = ${gtfsVersion}
            AND s.stop_id = ${stopId}
        )
        
        SELECT jsonb_object_agg(g.route_id, g.directions_grouped) AS routes_grouped FROM (
            SELECT d.route_id, jsonb_object_agg(d.destinations, d.all_trips) AS directions_grouped
            FROM (
                SELECT
                    r.route_id,
                    (SELECT string_agg(DISTINCT r.trip_headsign, ',')) AS destinations,
                    jsonb_agg(to_jsonb(r) - 'route_direction' ORDER BY r.departure_time ASC) AS all_trips
                FROM flat_results r
                GROUP BY r.route_id, r.route_direction
            ) d
            GROUP BY d.route_id
        ) g;
    `;
    
    return rows[0]!.routes_grouped ?? {};
}

export function createDeparturesForStopEndpoint(server: FastifyInstance) {
    server.get<{Querystring: StopDeparturesQuery}>('/api/departuresForStop', opts, endpoint);
}
