"""Local restaurant ledger. Staff approval is local to the host computer."""
import argparse,json,sqlite3,uuid
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
ROOT=Path(__file__).resolve().parents[1]
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--location',default='house')
    parser.add_argument('--approve',nargs=2,metavar=('RECEIPT','MEMBER'))
    parser.add_argument('--pending',action='store_true')
    args=parser.parse_args()
    folder=ROOT/'.local'
    folder.mkdir(exist_ok=True)
    db=sqlite3.connect(folder/'ledger.sqlite')
    db.execute('create table if not exists receipts(id text primary key,nickname text,level integer,score integer,tokens integer,location text,member text)')
    if args.pending:
        print(*db.execute('select id,nickname,tokens from receipts where member is null'),sep='\n')
        return
    if args.approve:
        receipt,member=args.approve
        with db:
            changed=db.execute('update receipts set member=? where id=? and member is null',(member,receipt)).rowcount
        print('Credit recorded.' if changed else 'Unknown or previously credited receipt.')
        print('Member balance:',db.execute('select coalesce(sum(tokens),0) from receipts where member=?',(member,)).fetchone()[0])
        return
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self,*a,**kw):
            super().__init__(*a,directory=str(ROOT/'dist'),**kw)
        def reply(self,data,status=200):
            body=json.dumps(data).encode()
            self.send_response(status)
            self.send_header('Content-Type','application/json')
            self.end_headers()
            self.wfile.write(body)
        def do_GET(self):
            if self.path=='/v1/config':
                return self.reply(dict(service='chili-house-ledger',location=args.location))
            if self.path=='/v1/leaderboard':
                with sqlite3.connect(folder/'ledger.sqlite') as conn:
                    rows=conn.execute('select nickname,max(score),location from receipts where member is not null group by member order by max(score) desc limit 10')
                    return self.reply(dict(entries=[dict(nickname=n,score=s,location=l) for n,s,l in rows]))
            super().do_GET()
        def do_POST(self):
            if self.path!='/v1/receipts':return self.reply({},404)
            try:
                size=int(self.headers.get('Content-Length','0'))
                if not 0<size<4096:raise ValueError()
                r=json.loads(self.rfile.read(size))
                receipt=str(uuid.UUID(r['id']))
                lv=r['level']
                if type(lv)!=int or not 1<=lv<=5 or type(r['tokens'])!=int or not 0<=r['tokens']<=8+2*lv or type(r['score'])!=int or not 0<=r['score']<=100000 or r['outcome'] not in ('won','lost'):raise ValueError()
                with sqlite3.connect(folder/'ledger.sqlite') as conn:
                    conn.execute('insert or ignore into receipts values(?,?,?,?,?,?,null)',(receipt,str(r['nickname'])[:24],lv,r['score'],r['tokens'],args.location))
                self.reply(dict(status='pending-staff'))
            except (ValueError,KeyError,TypeError):self.reply(dict(error='Invalid receipt'),400)
    print('Open http://127.0.0.1:4174 on the restaurant computer.',flush=True)
    ThreadingHTTPServer(('127.0.0.1',4174),Handler).serve_forever()
if __name__=='__main__':main()
