import json
import socket
import sys


def run_in_blender(code: str, strict_json: bool = False, host: str = "localhost", port: int = 9876, timeout: float = 600.0) -> dict:
    payload = json.dumps({
        "type": "execute",
        "code": code,
        "strict_json": strict_json,
    }) + "\0"
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(timeout)
        s.connect((host, port))
        s.sendall(payload.encode("utf-8"))
        buf = bytearray()
        while True:
            chunk = s.recv(65536)
            if not chunk:
                break
            buf.extend(chunk)
            if b"\0" in buf:
                break
    line, _, _ = buf.partition(b"\0")
    return json.loads(line.decode("utf-8"))


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: blender_exec.py <script.py> | --code \"<code>\"")
        sys.exit(2)
    if sys.argv[1] == "--code":
        src = sys.argv[2]
    else:
        with open(sys.argv[1], "r", encoding="utf-8") as fh:
            src = fh.read()
    resp = run_in_blender(src, strict_json=False)
    print(json.dumps(resp, indent=2))
    if resp.get("status") != "ok":
        sys.exit(1)
