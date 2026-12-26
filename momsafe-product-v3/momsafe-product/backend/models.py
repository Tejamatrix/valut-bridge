from typing import Literal
from datetime import date
from pydantic import BaseModel, ConfigDict, Field, field_validator
Lang=Literal["en","te","hi","ta","kn","ml"]
class Model(BaseModel):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=True)
class Language(Model):language:Lang
class Consent(Model):
    accepted:Literal[True]; fictional_only:Literal[True]
    adult:bool
class OtpRequest(Model):mobile:str=Field(pattern=r"^000000\d{4}$")
class OtpVerify(Model):
    mobile:str=Field(pattern=r"^000000\d{4}$")
    code:str=Field(pattern=r"^\d{6}$")
class Contact(Model):
    email:str=Field(default="",max_length=120)
    relative_name:str=Field(default="",max_length=80)
    relative_relation:str=Field(default="",max_length=50)
    relative_mobile:str=Field(default="",pattern=r"^(?:000000\d{4})?$")
    relative_permission:bool=False
    @field_validator("email")
    @classmethod
    def fake_email(cls,v):
        if v and (v.count("@")!=1 or not v.endswith(".example")):raise ValueError("Test email must end in .example")
        return v
class Address(Model):
    city:str=Field(default="",max_length=80)
    area:str=Field(default="",max_length=100)
    address:str=Field(default="",max_length=240)
    location_permission:bool=False
class About(Model):
    name:str=Field(min_length=1,max_length=80)
    age:int=Field(ge=1,le=100)
class Pregnancy(Model):
    lmp:date|None=None
    doctor_due:date|None=None
class Health(Model):
    conditions:str=Field(default="",max_length=600)
    allergies:str=Field(default="",max_length=300)
    medicines:str=Field(default="",max_length=600)
    doctor:str=Field(default="",max_length=120)
    hospital:str=Field(default="",max_length=160)
    hospital_phone:str=Field(default="",pattern=r"^(?:000000\d{4})?$")
    hospital_address:str=Field(default="",max_length=200)
class Checkin(Model):
    mood:Literal["happy","okay","tired","worried","low","skip"]
    symptoms:str=Field(default="",max_length=600)
    sleep:float|None=Field(default=None,ge=0,le=24)
    water:int|None=Field(default=None,ge=0,le=50)
class Reminder(Model):
    kind:Literal["appointment","medicine"]
    title:str=Field(min_length=1,max_length=100)
    date:date
    time:str=Field(pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
class Message(Model):
    text:str=Field(min_length=1,max_length=1500);language:Lang
class Confirm(Model):fields:dict[str,str|None]

class WeatherRequest(Model):
    city:Literal["hyderabad","visakhapatnam","vijayawada","chennai","bengaluru","kochi","delhi"]
