from http.server import HTTPServer, SimpleHTTPRequestHandler
import json, urllib.request, urllib.error, os

def load_env():
	env_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.env')
	if os.path.exists(env_file):
		with open(env_file, 'r', encoding='utf-8') as f:
			for line in f:
				line = line.strip()
				if line and not line.startswith('#') and '=' in line:
					k, v = line.split('=', 1)
					os.environ[k.strip()] = v.strip().strip('"').strip("'")

load_env()
AI_URL = os.environ.get('AI_URL', 'https://api.longcat.chat/openai/v1/chat/completions')
AI_KEY = os.environ.get('AI_KEY', '')

class ProxyHandler(SimpleHTTPRequestHandler):
	def do_POST(self):
		if self.path == '/api/ai':
			cl = int(self.headers.get('Content-Length', 0))
			body = self.rfile.read(cl)
			req = urllib.request.Request(AI_URL, data=body)
			req.add_header('Authorization', 'Bearer ' + AI_KEY)
			req.add_header('Content-Type', 'application/json')
			try:
				with urllib.request.urlopen(req) as resp:
					data = resp.read()
					self.send_response(200)
					self.send_header('Content-Type', 'application/json')
					self.end_headers()
					self.wfile.write(data)
			except urllib.error.HTTPError as e:
				err_body = e.read()
				self.send_response(e.code)
				self.send_header('Content-Type', 'application/json')
				self.end_headers()
				self.wfile.write(err_body)
			except Exception as e:
				self.send_response(502)
				self.send_header('Content-Type', 'application/json')
				self.end_headers()
				self.wfile.write(json.dumps({'error': str(e)}).encode())
		else:
			super().do_POST()

	def do_OPTIONS(self):
		self.send_response(200)
		self.send_header('Access-Control-Allow-Origin', '*')
		self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
		self.send_header('Access-Control-Allow-Headers', 'Content-Type')
		self.end_headers()

	def end_headers(self):
		self.send_header('Access-Control-Allow-Origin', '*')
		super().end_headers()


print('Server running at http://localhost:3000')
HTTPServer(('localhost', 3000), ProxyHandler).serve_forever()
