"""Append a dated, source-backed edition to the public card archive."""
import hashlib
import html
import json
import re
import sys
from datetime import datetime
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlencode, urljoin, urlsplit
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

DAY = datetime.now(ZoneInfo("Asia/Shanghai")).date().isoformat()
ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "docs" if (ROOT / "docs").is_dir() else ROOT
POLICY = "https://www.mee.gov.cn/zcwj/gwywj/"
DATA = "https://data.unesco.org/api/explore/v2.1/catalog/datasets/whc001/records?"
GROUP = {"general": "公考常识", "writing": "申论好词好句"}
TYPES = {"Cultural": "文化遗产", "Natural": "自然遗产", "Mixed": "文化与自然双重遗产"}

def fetch(url):
    req = Request(url, headers={"User-Agent": "StudyDeskPublicCards/1.0", "Accept": "*/*"})
    with urlopen(req, timeout=18) as res:
        return res.read(4_000_000).decode(res.headers.get_content_charset() or "utf-8", errors="replace")

def card(topic, concept, fields, source, url, **more):
    ident = hashlib.sha256(concept.encode()).hexdigest()[:32]
    return dict(id="net/d-"+topic[0]+"-"+ident, edition=DAY, topic=topic, concept=concept,
                group=GROUP[topic], fields=fields, source=source, url=url, **more)

def heritage(used):
    for code in ["CN","IT","GR","EG","IN","FR","JP","MX","PE","GB","DE","ES"]:
        query = urlencode({"where":f'iso_codes="{code}"',"limit":100,"order_by":"id_no"})
        rows = json.loads(fetch(DATA+query))["results"]
        for r in rows:
            name,kind,uid = r.get("name_zh"),TYPES.get(r.get("category")),str(r.get("id_no",""))
            concept = "世界遗产类别-"+uid
            if not name or not kind or not uid.isdigit() or concept in used:
                continue
            options = [value for value in TYPES.values() if value!=kind]
            year = str(r.get("date_inscribed") or "")[:4]
            year_text = f"该项目在{year}年列入名录。" if year.isdigit() else ""
            clues = {"文化遗产":"判断依据是人类创造的历史、艺术或建筑价值。","自然遗产":"判断依据是当地的地貌、生态系统或生物多样性等自然价值。","文化与自然双重遗产":"该项目同时符合文化类和自然类遴选标准。"}
            yield card("general",concept,["人文地理 · 世界遗产",f"据联合国教科文组织名录，「{name}」属于哪一类世界遗产？",kind,*options,year_text+clues[kind]],"联合国教科文组织 · 世界遗产名录","https://whc.unesco.org/en/list/"+uid+"/")

class PolicyHTML(HTMLParser):
    def __init__(self):
        super().__init__(); self.links=[]; self.paras=[]; self.parts=None; self.title=[]
        self.in_title=False
    def handle_starttag(self,tag,attrs):
        if tag=="a":
            href=dict(attrs).get("href","")
            if re.fullmatch(r"\.?/?\d{6}/t\d{8}_\d+\.shtml",href): self.links.append(href)
        if tag=="title": self.in_title=True
        if tag in ("p","div","li"): self.parts=[]
        if tag=="br" and self.parts is not None: self.parts.append(" ")
    def handle_endtag(self,tag):
        if tag=="title": self.in_title=False
        if tag in ("p","div","li") and self.parts is not None:
            self.paras.append("".join(self.parts).strip()); self.parts=None
    def handle_data(self,data):
        if self.parts is not None: self.parts.append(data)
        if self.in_title: self.title.append(data)

# Each worked example is an original application to a hypothetical local problem.
CASES=[
 ("师资|教师|教研", "区教育局可安排骨干教师进校听课，围绕一节实验课共同备课，再用学生的实际操作检验教学改进。"),
 ("青少年|中小学|校园|科学课", "学校可把社区科技馆纳入校外课堂，让学生带着问题参观，返校后用一次小实验验证自己的解释。"),
 ("农业|农技|农民", "乡镇可按作物生长周期组织田间示范，请农技员现场答疑，并在下一轮走访中核对农户能否独立操作。"),
 ("养老|老年|适老", "社区可请老人现场走一遍服务流程，记录他们在哪一步需要帮助，再据此调整窗口和上门服务的安排。"),
 ("开放|共享|场馆", "可先梳理辖区可开放的场地、设备和空闲时段，公布预约办法，让有需求的学校和社区按时使用。"),
 ("培训|技能|劳动者", "可按岗位收集最常见的操作难题，设置短课和实操环节，用学员独立完成任务的情况检验培训效果。"),
 ("资源|平台|数据", "可先清点分散在各单位的资源，列明使用条件、联系人和办理时限，使基层能查得到、接得上、用得好。"),
 ("科普|科学传播|宣传", "社区可从居民常问的问题中选题，邀请专业人员用实物演示，再根据现场提问调整下一场活动。"),
 ("企业|就业|岗位", "可按企业的实际岗位需求列出技能清单，安排求职者试岗体验，并跟踪用工双方反馈以调整培训内容。"),
 ("服务|供给|群众", "街道可用居民访谈核对服务缺口，先在需求集中的社区试办，再根据使用人数和回访意见调整布点。"),
 ("监测|评估|评价", "可为每项任务确定可观察的指标，定期核对办理记录和现场变化，把未达预期的问题列入下一轮整改。"),
 ("协同|合作|联动", "可由牵头单位把跨部门事项拆成任务清单，约定交接时限，再由同一窗口向服务对象反馈结果。"),
 ("设施|建设|基础", "可逐点摸排设施的使用频率和维修需求，优先改造影响日常使用的点位，完工后邀请使用者参加验收。")]
VERBS="推动|提高|提升|加强|统筹|优化|健全|完善|深化|扩大|推进|创新|促进|建设|培育|实施|强化|鼓励|拓展|丰富|建立|整合|开发|支持"

def pieces(paras):
    for para in paras:
        s=re.sub(r"\s+","",para)
        s=re.sub(r"^（[一二三四五六七八九十]+）","",s)
        m=re.match(r"((?:"+VERBS+r")[\u4e00-\u9fff、]{4,24})。([^。！？]{10,85})。",s)
        if m: yield m.groups()

def writing(used):
    for index in ["index.shtml","index_1.shtml","index_2.shtml","index_3.shtml","index_4.shtml"]:
        page=PolicyHTML(); page.feed(fetch(POLICY if index=="index.shtml" else urljoin(POLICY,index)))
        for path in dict.fromkeys(page.links):
            url=urljoin(POLICY,path)
            if urlsplit(url).hostname!="www.mee.gov.cn": continue
            doc=PolicyHTML()
            try: doc.feed(fetch(url))
            except (OSError,UnicodeError): continue
            title=html.unescape("".join(doc.title)).split("_")[0].strip()
            if not title or not any(s in title for s in ("意见","方案","规划","措施","纲要","通知")): continue
            rows=list(dict.fromkeys(pieces(doc.paras)))
            for heading,evidence in rows:
                if heading in used or len(evidence)>68: continue
                case=next((ex for rx,ex in CASES if re.search(rx,heading+" "+evidence)),None)
                wrong=[h for h,_ in rows if h!=heading and not any(x in evidence for x in [h,h[2:]])]
                if not case or len(wrong)<2: continue
                yield card("writing",heading,["归纳概括","政策材料节选：“"+evidence+"。”\n若把这项做法概括为一个要点，哪句最贴合？",heading,wrong[0],wrong[-1],"先找材料里的服务对象和实际动作，再用动宾短语概括。对策题可进一步交代执行方式。"],"生态环境部转载 · "+title,url,usage="归纳概括／提出对策",phrase=heading,example="为"+heading+"，"+case)

def main():
    target=PUBLIC/"daily.json"; data=json.loads(target.read_text(encoding="utf-8")); cards=data["cards"]
    check="--check" in sys.argv
    for topic,produce in [("general",heritage),("writing",writing)]:
        count=0 if check else sum(c["edition"]==DAY and c["topic"]==topic for c in cards)
        if count>=2: continue
        used={c["concept"] for c in cards if c["topic"]==topic}
        used.update(c["fields"][2] for c in json.loads((PUBLIC/"starter.json").read_text("utf-8"))[topic] if topic=="writing")
        examples=set()
        for c in produce(used):
            if c["concept"] in used or (topic=="writing" and c["example"].split("，",1)[-1] in examples): continue
            used.add(c["concept"])
            if topic=="writing": examples.add(c["example"].split("，",1)[-1])
            c["seq"]=len(cards)+1; cards.append(c); count+=1
            print(topic,c["concept"],c["url"])
            if count==2: break
        if count!=2: raise RuntimeError("Insufficient verified new cards for "+topic)
    if not check:
        tmp=target.with_suffix(".tmp");tmp.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8");tmp.replace(target)

if __name__=="__main__": main()
