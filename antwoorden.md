# Antwoorden op de open vragen

## Vraag 1: waar komt REST vandaan?

De term REST werd bedacht door Roy Fielding, in zijn doctoraatsthesis Architectural Styles and the Design of Network-based Software Architectures aan de University of California, Irvine, in 2000. De vraag spreekt over een reparatiecafé-API, maar ik pas het toe op mijn eigen badge-API.

Een eerste beperking is client-server. In mijn project heb ik twee aparte mappen: badge-app voor de frontend (Angular) en badge-api voor de backend (Express). Daardoor zijn ze van elkaar gescheiden.

Een tweede beperking is stateless. De browser stuurt bij elke request een token mee via een cookie. De server onthoudt dus niet wie er ingelogd is, maar controleert bij elke request opnieuw het token. In mijn code gebeurt dat in de functie authenticate in auth.js.

Een derde beperking is uniform interface. Die zie je in mijn API bijvoorbeeld bij GET /badge-owners om alle badgehouders op te halen en POST /badge-owners om een nieuwe badgehouder aan te maken. Het adres bepaalt over welke gegevens het gaat, en het HTTP-werkwoord bepaalt wat ermee gebeurt.

Ik zou voor dit project geen GraphQL gebruiken, omdat mijn project niet zo groot of complex is. REST is eenvoudiger om te gebruiken, en ik kan per route bepalen welke gebruiker toegang heeft tot welke functies. GraphQL zou mijn project onnodig ingewikkeld maken.

Bron: <https://ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm>

---

## Vraag 2: methodes en statuscodes

GET, HEAD, OPTIONS en TRACE zijn safe, omdat ze geen gegevens aanpassen op de server. Deze methodes zijn ook idempotent, samen met PUT en DELETE. Idempotent betekent dat dezelfde request één keer of meerdere keren sturen hetzelfde eindresultaat geeft op de server. POST is niet idempotent, omdat je bij elke request iets nieuws kan aanmaken.

Als ik twee keer DELETE /badge-owners/7 uitvoer, krijg ik de eerste keer een 204, omdat de badgehouder verwijderd is. De tweede keer krijg ik een 404, omdat de badgehouder niet meer bestaat. DELETE is toch idempotent: de statuscode verschilt, maar het eindresultaat op de server blijft hetzelfde.

Een 401 krijg je wanneer je niet ingelogd bent, bijvoorbeeld als je zonder token GET /badge-owners doet. Een 403 krijg je wanneer je wel ingelogd bent, maar geen toestemming hebt. Bijvoorbeeld wanneer een gewone badgehouder DELETE /rooms/3 probeert, terwijl alleen de superadmin ruimtes mag verwijderen.

200 betekent dat de request gelukt is, bijvoorbeeld bij GET /badge-owners.
201 betekent dat er iets nieuws is aangemaakt, bijvoorbeeld een nieuwe badgehouder met POST /badge-owners.
204 betekent dat de request gelukt is, maar dat er geen gegevens worden teruggestuurd, bijvoorbeeld bij DELETE /badge-owners/7.

Bron: <https://www.rfc-editor.org/rfc/rfc9110#section-9.2>

---

## Vraag 3: CORS

Mijn Angular-app draait op localhost:4200 en mijn API op localhost:3000. Omdat ze verschillende poorten gebruiken, ziet de browser dit als twee verschillende origins. Een origin bestaat namelijk uit het protocol, het adres en de poort. De browser blokkeert het antwoord als de API niet expliciet toestaat dat een andere origin het mag lezen. In Insomnia werkt het wel, omdat Insomnia geen browser is en deze beveiligingsregel niet toepast.

Een preflight is een OPTIONS-request die de browser eerst verstuurt, om te controleren of de echte request is toegestaan. Bij de PATCH uit de opdracht gebeurt dit omdat PATCH geen eenvoudige HTTP-methode is, en omdat er een Authorization-header wordt meegestuurd.

Er zijn twee manieren om dit tijdens de ontwikkeling op te lossen:

1. CORS instellen in Express, bijvoorbeeld met het pakket cors, en toestemming geven aan localhost:4200.
2. Een proxy gebruiken in Angular (proxy.conf.json) die de requests doorstuurt naar poort 3000. Daardoor denkt de browser dat alles van dezelfde origin komt.

Ik kies voor de proxy, omdat dit makkelijker is voor mijn project. In mijn server.js staat ook dat ik geen CORS nodig heb omdat Angular via de proxy praat. Als mijn frontend en backend later op dezelfde origin draaien, heb ik ook geen CORS nodig.

Bron: <https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS>

---

## Vraag 4: waar bewaar je het token?

Volgens OWASP bewaar je een token beter niet in localStorage, omdat JavaScript altijd toegang heeft tot die gegevens. Daardoor kan iemand je token stelen.

Dat gebeurt bij een XSS-aanval. Een aanvaller slaagt erin zijn eigen JavaScript uit te voeren op mijn website, bijvoorbeeld via een invoerveld dat later zonder controle op de pagina wordt getoond. Zijn script kan dan het token uit localStorage lezen en naar zijn eigen server sturen. Daarna kan hij met dat token doen alsof hij de gebruiker is.

In mijn project bewaar ik het token daarom in een httpOnly-cookie. JavaScript kan deze cookie niet lezen, maar de browser stuurt hem wel automatisch mee bij elke request. Dat zie je in POST /login in auth.js.

Daardoor ontstaat wel een ander risico, namelijk CSRF. Daarbij laat een andere website de browser van de gebruiker ongewenste requests naar mijn API sturen, en de cookie gaat automatisch mee. Om dat te voorkomen gebruik ik sameSite: 'strict', zodat de cookie niet wordt meegestuurd bij requests vanaf andere websites. In productie gebruik ik ook secure: true, zodat de cookie alleen via HTTPS wordt verstuurd.

Bron: <https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html>
