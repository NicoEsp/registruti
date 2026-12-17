// País del visitante, solo para elegir la moneda por defecto del precio.
// El header lo pone Vercel en el edge. Las páginas no lo leen: siguen
// estáticas. El cliente consulta esto una vez si no hay una elección guardada.

export const runtime = "edge";

export function GET(request: Request) {
  const country = request.headers.get("x-vercel-ip-country");
  return Response.json(
    { country: country && country.trim() ? country.trim() : null },
    {
      headers: { "Cache-Control": "private, no-store" },
    }
  );
}
