import {Injectable} from '@angular/core';
import {
  AbstractControl,
  FormGroup,
  ValidationErrors,
  ValidatorFn,
} from "@angular/forms";


@Injectable({
  providedIn: 'root'
})
export class NiftyValidation {


  /*
    existEmail = (control: AbstractControl) => {
      return this.api.availableEmail({email: control.value}).pipe(
        map(response => (!response.valid ? {emailExist: true} : null)),
        catchError((err) => of(err.message))
      );
    }

    existCPF = (control: AbstractControl) => {
      return this.api.availableCPF({cpf: control.value}).pipe(
        map(response => (!response.valid ? {cpfExist: true} : null)),
        catchError((err) => of(err.message))
      );
    }*/

  static isValidCpf = (): ValidatorFn => {
    return (control: AbstractControl): ValidationErrors | null => {
      if (NiftyValidation.validCPF(control.value)) {
        return null;
      } else {
        return {cpfNotValid: true};
      }
    }
  }


  static isValidDate = (): ValidatorFn => {
    return (control: AbstractControl): ValidationErrors | null => {
      const valid = (dateString: any) => {
        if (dateString.length < 10)
          return true
        dateString = dateString.trim();
        if (!/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(dateString))
          return false;
        const parts = dateString.split("/");
        const day = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10);
        const year = parseInt(parts[2], 10);

        if (year < 1000 || year > 3000)
          return false;
        if (month == 0 || month > 12)
          return false;
        if (day == 0 || day > 31)
          return false;
        const monthLength = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

        if (year % 400 == 0 || (year % 100 != 0 && year % 4 == 0))
          monthLength[1] = 29;

        return day > 0 && day <= monthLength[month - 1];
      };
      if (valid(control.value)) {
        return null;
      } else {
        return {invalidDate: true};
      }
    }
  }


  static matchValidator(controlName: string, checkControlName: string): ValidatorFn {
    return (controls: AbstractControl) => {
      const control = controls.get(controlName);
      const checkControl = controls.get(checkControlName);
      if (checkControl?.errors && !checkControl.errors['matching']) {
        return null;
      }
      if (control?.value !== checkControl?.value) {
        controls.get(checkControlName)?.setErrors({matching: true});
        return {matching: true};
      } else {
        return null;
      }
    };
  }

  static validCPF(cpf: string): boolean {
    if (cpf == null) {
      return false;
    }
    cpf = cpf.replace(/[^\d]+/g, '');

    if (cpf.length !== 11) {
      return false;
    }
    if (
      cpf === '00000000000' ||
      cpf === '11111111111' ||
      cpf === '22222222222' ||
      cpf === '33333333333' ||
      cpf === '44444444444' ||
      cpf === '55555555555' ||
      cpf === '66666666666' ||
      cpf === '77777777777' ||
      cpf === '88888888888' ||
      cpf === '99999999999'
    ) {
      return false;
    }

    let numero: number = 0;
    let caracter: string = '';
    let numeros: string = '0123456789';
    let j: number = 10;
    let somatorio: number = 0;
    let resto: number = 0;
    let digito1: number = 0;
    let digito2: number = 0;
    let cpfAux: string = '';
    cpfAux = cpf.substring(0, 9);
    for (let i: number = 0; i < 9; i++) {
      caracter = cpfAux.charAt(i);
      if (numeros.search(caracter) == -1) {
        return false;
      }
      numero = Number(caracter);
      somatorio = somatorio + numero * j;
      j--;
    }
    resto = somatorio % 11;
    digito1 = 11 - resto;
    if (digito1 > 9) {
      digito1 = 0;
    }
    j = 11;
    somatorio = 0;
    cpfAux = cpfAux + digito1;
    for (let i: number = 0; i < 10; i++) {
      caracter = cpfAux.charAt(i);
      numero = Number(caracter);
      somatorio = somatorio + numero * j;
      j--;
    }
    resto = somatorio % 11;
    digito2 = 11 - resto;
    if (digito2 > 9) {
      digito2 = 0;
    }
    cpfAux = cpfAux + digito2;
    if (cpf != cpfAux) {
      return false;
    } else {
      return true;
    }
  }

  static message(error: any) {
    let text: string = '';
    if (error) {
      switch (error.error_name) {
        case 'required':
          text = `${error.control_name} é obrigatório!`;
          break;
        case 'pattern':
          text = `${error.control_name} tem padrão errado!`;
          break;
        case 'email':
          text = `${error.control_name} tem formato de e-mail errado!`;
          break;
        case 'minlength':
          text = `${error.control_name} tem comprimento errado! comprimento necessário: ${error.error_value.requiredLength}`;
          break;
        case 'areEqual':
          text = `${error.control_name} deve ser igual!`;
          break;
        default:
          text = `${error.control_name}: ${error.error_name}: ${error.error_value}`;
      }
    }
    return text;
  }

  static messageError(field: string, validation: ValidationErrors) {
    let text = '';
    let error = '';
    Object.keys(validation).forEach(keyError => {
      error = keyError
    });
    if (error) {
      switch (error) {
        case 'required':
          text = `${field} é obrigatório!`;
          break;
        case 'pattern':
          text = `${field} tem padrão errado!`;
          break;
        case 'cpfNotValid':
          text = `O Cpf informado é inválido!`;
          break;
        case 'emailExist':
          text = `Este email já está sendo utilizado por outro cadastro.`;
          break;
        case 'cpfExist':
          text = `Este CPF já está sendo utilizado por outro cadastro.`;
          break;
        case 'email':
          text = `${field} tem formato de e-mail errado!`;
          break;
        case 'invalidDate':
          text = `${field} tem formato de data errado!`;
          break;
        case 'minlength':
          text = `${field} tem comprimento errado!`;
          break;
        case 'matching':
          text = `${field} deve ser igual!`;
          break;
        case 'areEqual':
          text = `${field} deve ser igual!`;
          break;
        default:
          text = `${field}: ${error}`;
      }
    }
    return text;
  }

  static getFormValidationErrors(controls: any): any[] {
    let errors: any[] = [];
    Object.keys(controls).forEach(key => {
      const control = controls[key];
      if (control instanceof FormGroup) {
        errors = errors.concat(this.getFormValidationErrors(control.controls));
      }
      const controlErrors = controls[key].errors;
      if (controlErrors !== null) {
        Object.keys(controlErrors).forEach(keyError => {
          errors.push({
            control_name: key,
            error_name: keyError,
            error_value: controlErrors[keyError]
          });
        });
      }
    });
    return errors;
  }

  static getFormControlText(form: FormGroup): string {
    const error = this.getFormValidationErrors(form.controls).shift();
    return this.message(error);
  }

  static notifyFormFieldsError(form: FormGroup) {
    const errors = NiftyValidation.getFormValidationErrors(form.controls);
    if (errors) {
      errors.forEach((item) => {
        let text = NiftyValidation.message(item);
        /*SystemService.snotify({
          message: `<strong>Ops! ${text}.</strong>`
        }, {
          timer: 4000,
          type: 'danger',
          icon: 'pli-close icon-2x',
        });*/
      });
    }
  }
}
