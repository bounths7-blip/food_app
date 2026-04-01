import json
import mimetypes
import os
from http import HTTPStatus
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from threading import Lock
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = Path(os.environ.get('DATA_DIR', str(BASE_DIR / 'data'))).resolve()
STATE_PATH = DATA_DIR / 'state.json'
HOST = os.environ.get('HOST', '0.0.0.0')
PORT = int(os.environ.get('PORT', '8010'))
LOCK = Lock()
PUBLIC_BASE_URL = os.environ.get('PUBLIC_BASE_URL', '').strip()

MENU_ITEMS = [
    {"id": 1, "name": "ຜັດໄທ", "price": 60000, "category": "ອາຫານຈານດຽວ", "description": "ຜັດເສັ້ນກັບກຸ້ງ ແລະ ຊອດຫວານມັນ", "icon": "🍜"},
    {"id": 2, "name": "ເຂົ້າຜັດປູ", "price": 70000, "category": "ອາຫານຈານດຽວ", "description": "ເຂົ້າຜັດຫອມໆ ພ້ອມເນື້ອປູ", "icon": "🍚"},
    {"id": 3, "name": "ເຂົ້າຜັດໝູ", "price": 50000, "category": "ອາຫານຈານດຽວ", "description": "ອິ່ມງ່າຍ ກິນໄດ້ທຸກເວລາ", "icon": "🍛"},
    {"id": 4, "name": "ຕົ້ມຍຳກຸ້ງ", "price": 80000, "category": "ຕົ້ມ-ແກງ", "description": "ສົ້ມ ເຜັດ ຫອມສະໝຸນໄພ", "icon": "🍲"},
    {"id": 5, "name": "ຕົ້ມຍຳໄກ່", "price": 65000, "category": "ຕົ້ມ-ແກງ", "description": "ນ້ຳຊຸບເຂັ້ມ ຊົດຄ່ອງ", "icon": "🥣"},
    {"id": 6, "name": "ແກງປູ", "price": 75000, "category": "ຕົ້ມ-ແກງ", "description": "ແກງປູລົດຊາດຈັດຈ້ານ", "icon": "🦀"},
    {"id": 7, "name": "ແກງເຫັດ", "price": 45000, "category": "ຕົ້ມ-ແກງ", "description": "ເບົາທ້ອງ ກິນສະບາຍ", "icon": "🍄"},
    {"id": 8, "name": "ຕຳໝາກຫຸ່ງ", "price": 50000, "category": "ຍຳ-ສະຫຼັດ", "description": "ແຊບແບບລາວ ສົດ ເຜັດ ນົວ", "icon": "🥗"},
    {"id": 9, "name": "ຍຳທະເລ", "price": 90000, "category": "ຍຳ-ສະຫຼັດ", "description": "ລວມອາຫານທະເລ ກັບນ້ຳຍຳເຂັ້ມ", "icon": "🦐"},
    {"id": 10, "name": "ໄກ່ທອດ", "price": 55000, "category": "ຂອງທອດ", "description": "ນອກກອບ ໃນນຸ່ມ", "icon": "🍗"},
    {"id": 11, "name": "ໝູທອດ", "price": 65000, "category": "ຂອງທອດ", "description": "ແຊບກັບແຈ່ວຮ້ອນ", "icon": "🥩"},
    {"id": 12, "name": "ສະຫຼັດທະເລ", "price": 90000, "category": "ຍຳ-ສະຫຼັດ", "description": "ຜັກສົດກັບອາຫານທະເລ", "icon": "🥬"},
    {"id": 13, "name": "ເບຍລາວ", "price": 25000, "category": "ເຄື່ອງດື່ມ", "description": "ເບຍເຢັນສຳລັບກິນຄູ່ອາຫານ", "icon": "🍺"},
    {"id": 14, "name": "ນ້ຳປັ່ນ", "price": 20000, "category": "ເຄື່ອງດື່ມ", "description": "ເຢັນຊື່ນໃຈ", "icon": "🥤"},
    {"id": 15, "name": "ນ້ຳໝາກພ້າວ", "price": 18000, "category": "ເຄື່ອງດື່ມ", "description": "ຫອມຫວານ ດື່ມງ່າຍ", "icon": "🥥"},
    {"id": 16, "name": "ເຂົ້າໜຽວ", "price": 10000, "category": "ອາຫານຈານດຽວ", "description": "ອາຫານຄູ່ທຸກເມນູ", "icon": "🍙"}
]


def default_state():
    return {
        'menu': MENU_ITEMS,
        'tables': [
            {
                'id': index + 1,
                'number': index + 1,
                'status': 'available',
                'items': [],
                'total': 0
            }
            for index in range(10)
        ],
        'orders': [],
        'nextOrderId': 1
    }


def compute_total(items):
    return sum(int(item.get('price', 0)) * int(item.get('quantity', 0)) for item in items)


def sync_table(table):
    table['total'] = compute_total(table.get('items', []))
    table['status'] = 'occupied' if table.get('items') else 'available'
    return table


def ensure_state():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not STATE_PATH.exists():
        STATE_PATH.write_text(json.dumps(default_state(), ensure_ascii=False, indent=2), encoding='utf-8')


def load_state():
    ensure_state()
    data = json.loads(STATE_PATH.read_text(encoding='utf-8'))
    data.setdefault('menu', MENU_ITEMS)
    data.setdefault('tables', default_state()['tables'])
    data.setdefault('orders', [])
    data.setdefault('nextOrderId', 1)
    for table in data['tables']:
        sync_table(table)
    return data


def save_state(data):
    for table in data.get('tables', []):
        sync_table(table)
    STATE_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')


def json_response(handler, payload, status=HTTPStatus.OK):
    body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
    handler.send_response(status)
    handler.send_header('Content-Type', 'application/json; charset=utf-8')
    handler.send_header('Content-Length', str(len(body)))
    handler.send_cors()
    handler.end_headers()
    handler.wfile.write(body)


def get_public_base_url(handler):
    if PUBLIC_BASE_URL:
        return PUBLIC_BASE_URL.rstrip('/')

    forwarded_proto = handler.headers.get('X-Forwarded-Proto')
    forwarded_host = handler.headers.get('X-Forwarded-Host')
    host = forwarded_host or handler.headers.get('Host', f'127.0.0.1:{PORT}')
    scheme = forwarded_proto or ('https' if PORT == 443 else 'http')
    return f'{scheme}://{host}'.rstrip('/')


class AppHandler(BaseHTTPRequestHandler):
    def send_cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')

    def do_OPTIONS(self):
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_cors()
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == '/api/state':
            with LOCK:
                return json_response(self, load_state())
        if parsed.path == '/api/config':
            return json_response(self, {'publicBaseUrl': f'{get_public_base_url(self)}/Food.html'})
        return self.serve_static(parsed.path)

    def do_POST(self):
        parsed = urlparse(self.path)
        content_length = int(self.headers.get('Content-Length', '0'))
        raw = self.rfile.read(content_length) if content_length else b'{}'
        payload = json.loads(raw.decode('utf-8') or '{}')

        with LOCK:
            state = load_state()

            if parsed.path == '/api/order':
                result = self.handle_order(state, payload)
                save_state(state)
                return json_response(self, result)

            if parsed.path == '/api/pay':
                result = self.handle_pay(state, payload)
                save_state(state)
                return json_response(self, result)

            if parsed.path == '/api/mark-seen':
                for order in state['orders']:
                    if order.get('status') == 'pending':
                        order['isNew'] = False
                save_state(state)
                return json_response(self, state)

            if parsed.path == '/api/reset':
                state = default_state()
                save_state(state)
                return json_response(self, state)

        return json_response(self, {'error': 'Not found'}, status=HTTPStatus.NOT_FOUND)

    def handle_order(self, state, payload):
        table_id = int(payload['tableId'])
        items = payload.get('items', [])
        table = next((item for item in state['tables'] if item['id'] == table_id), None)
        if table is None:
            return {'error': 'Table not found'}

        existing = {item['id']: item for item in table['items']}
        for item in items:
            item_id = int(item['id'])
            qty = int(item['quantity'])
            if item_id in existing:
                existing[item_id]['quantity'] += qty
            else:
                existing[item_id] = {
                    'id': item_id,
                    'name': item['name'],
                    'price': int(item['price']),
                    'quantity': qty
                }

        table['items'] = list(existing.values())
        sync_table(table)

        order_total = compute_total(items)
        state['orders'].append({
            'id': state['nextOrderId'],
            'tableId': table['id'],
            'tableNumber': table['number'],
            'items': items,
            'total': order_total,
            'status': 'pending',
            'isNew': True,
            'createdAt': __import__('datetime').datetime.now().isoformat()
        })
        state['nextOrderId'] += 1
        return state

    def handle_pay(self, state, payload):
        table_id = int(payload['tableId'])
        table = next((item for item in state['tables'] if item['id'] == table_id), None)
        if table is None:
            return {'error': 'Table not found'}

        for order in state['orders']:
            if order.get('tableId') == table_id and order.get('status') == 'pending':
                order['status'] = 'paid'
                order['isNew'] = False

        table['items'] = []
        sync_table(table)
        return state

    def serve_static(self, path):
        target = 'Food.html' if path in ('', '/') else path.lstrip('/')
        file_path = (BASE_DIR / target).resolve()
        if not str(file_path).startswith(str(BASE_DIR)) or not file_path.exists() or file_path.is_dir():
            self.send_error(HTTPStatus.NOT_FOUND, 'Not Found')
            return

        mime_type, _ = mimetypes.guess_type(str(file_path))
        body = file_path.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header('Content-Type', f'{mime_type or "application/octet-stream"}; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        print(f'[server] {self.address_string()} - {fmt % args}')


if __name__ == '__main__':
    ensure_state()
    server = ThreadingHTTPServer((HOST, PORT), AppHandler)
    print(f'Server running: http://127.0.0.1:{PORT}/Food.html')
    if PUBLIC_BASE_URL:
        print(f'Public URL: {PUBLIC_BASE_URL.rstrip("/")}/Food.html')
    print(f'Data file: {STATE_PATH}')
    server.serve_forever()
